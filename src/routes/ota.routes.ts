import { Router, Request, Response } from 'express';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

const router = Router();

const OTA_ROOT = path.resolve(process.cwd(), 'public', 'ota');

function sha256Base64Url(filePath: string): string {
  const data = fs.readFileSync(filePath);
  return crypto
    .createHash('sha256')
    .update(data)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function deterministicUuid(seed: string): string {
  const hash = crypto.createHash('sha256').update(seed).digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}

function resolveOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'preschoolb-production.up.railway.app';
  return `${proto}://${host}`;
}

// Serve static OTA files: /api/v1/ota/:appSlug/files/:runtimeVersion/...
router.use('/:appSlug/files/:runtimeVersion', (req: Request, res: Response, next) => {
  const appSlug = String(req.params.appSlug).replace(/[^a-zA-Z0-9_-]/g, '');
  const runtimeVersion = String(req.params.runtimeVersion).replace(/[^a-zA-Z0-9._-]/g, '');
  const dir = path.join(OTA_ROOT, appSlug, runtimeVersion);
  if (!fs.existsSync(dir)) {
    return res.status(404).json({ success: false, message: 'OTA bundle directory not found' });
  }
  return express.static(dir)(req, res, next);
});

// Status endpoint: /api/v1/ota/:appSlug/status
router.get('/:appSlug/status', (req: Request, res: Response) => {
  const appSlug = String(req.params.appSlug).replace(/[^a-zA-Z0-9_-]/g, '');
  const appDir = path.join(OTA_ROOT, appSlug);
  const runtimes = fs.existsSync(appDir)
    ? fs.readdirSync(appDir).filter((name) => fs.existsSync(path.join(appDir, name, 'metadata.json')))
    : [];
  return res.status(200).json({
    success: true,
    appSlug,
    otaReady: true,
    publishedRuntimes: runtimes,
  });
});

// Expo Updates Protocol v1 Manifest Endpoint: /api/v1/ota/:appSlug/manifest
router.get('/:appSlug/manifest', (req: Request, res: Response) => {
  const appSlug = String(req.params.appSlug).replace(/[^a-zA-Z0-9_-]/g, '');
  const platform = String(req.header('expo-platform') || req.query.platform || 'android');
  const runtimeVersion = String(req.header('expo-runtime-version') || req.query.runtimeVersion || '1.0.0').replace(
    /[^a-zA-Z0-9._-]/g,
    ''
  );
  const currentUpdateId = req.header('expo-current-update-id');

  if (platform !== 'android' && platform !== 'ios') {
    return res.status(400).json({ error: 'Unsupported platform' });
  }

  const bundleDir = path.join(OTA_ROOT, appSlug, runtimeVersion);
  const metadataPath = path.join(bundleDir, 'metadata.json');

  if (!fs.existsSync(metadataPath)) {
    // No published OTA update yet -> embedded APK bundle continues to run seamlessly
    res.setHeader('expo-protocol-version', '1');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('cache-control', 'private, max-age=0');
    return res.status(204).end();
  }

  try {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
    const platformMeta = metadata?.fileMetadata?.[platform];
    if (!platformMeta || !platformMeta.bundle) {
      return res.status(204).end();
    }

    const bundleRelPath = String(platformMeta.bundle).replace(/^\/+/, '');
    const bundleFullPath = path.join(bundleDir, bundleRelPath);
    if (!fs.existsSync(bundleFullPath)) {
      return res.status(204).end();
    }

    const bundleHash = sha256Base64Url(bundleFullPath);
    const updateId = deterministicUuid(`${appSlug}:${runtimeVersion}:${bundleHash}`);

    if (currentUpdateId && currentUpdateId === updateId) {
      res.setHeader('expo-protocol-version', '1');
      res.setHeader('expo-sfv-version', '0');
      res.setHeader('cache-control', 'private, max-age=0');
      return res.status(204).end();
    }

    const origin = resolveOrigin(req);
    const filesBaseUrl = `${origin}/api/v1/ota/${appSlug}/files/${runtimeVersion}`;

    const assets = (platformMeta.assets || [])
      .map((asset: { path: string; ext: string }) => {
        const rel = String(asset.path).replace(/^\/+/, '');
        const full = path.join(bundleDir, rel);
        if (!fs.existsSync(full)) return null;
        const hash = sha256Base64Url(full);
        return {
          hash,
          key: path.basename(rel),
          contentType: asset.ext === 'png' ? 'image/png' : asset.ext === 'jpg' || asset.ext === 'jpeg' ? 'image/jpeg' : 'application/octet-stream',
          fileExtension: `.${asset.ext}`,
          url: `${filesBaseUrl}/${rel.replace(/\\/g, '/')}`,
        };
      })
      .filter(Boolean);

    const manifest = {
      id: updateId,
      createdAt: fs.statSync(metadataPath).mtime.toISOString(),
      runtimeVersion,
      launchAsset: {
        hash: bundleHash,
        key: path.basename(bundleRelPath, path.extname(bundleRelPath)),
        contentType: 'application/javascript',
        url: `${filesBaseUrl}/${bundleRelPath.replace(/\\/g, '/')}`,
      },
      assets,
      metadata: {},
      extra: {
        expoClient: {
          name: appSlug,
          slug: appSlug,
        },
      },
    };

    const boundary = `----ExpoUpdatesBoundary${crypto.randomBytes(8).toString('hex')}`;
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="manifest"',
      'Content-Type: application/json; charset=utf-8',
      '',
      JSON.stringify(manifest),
      `--${boundary}--`,
      '',
    ].join('\r\n');

    res.setHeader('expo-protocol-version', '1');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('cache-control', 'private, max-age=0');
    res.setHeader('content-type', `multipart/mixed; boundary=${boundary}`);
    return res.status(200).send(body);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to read OTA manifest' });
  }
});

export default router;
