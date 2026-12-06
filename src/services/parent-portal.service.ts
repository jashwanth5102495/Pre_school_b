import bcrypt from 'bcryptjs';
import { prisma } from '../config/database';
import { AttendanceStatus, SchoolRole, UserStatus } from '@prisma/client';

function normalizePhone(raw?: string | null): string {
  return (raw || '').replace(/[^\d+]/g, '').trim();
}

export async function ensureParentAccountForStudent(
  schoolId: string,
  student: {
    id: string;
    studentCode?: string;
    parentName?: string | null;
    parentEmail?: string | null;
    parentPhone?: string | null;
    parentUserId?: string | null;
  },
  customPassword?: string
) {
  const cleanEmail = (student.parentEmail || '').trim().toLowerCase();
  const cleanPhone = (student.parentPhone || '').trim();
  const normalizedDigits = normalizePhone(cleanPhone);

  // 1. Check if a parent SchoolUser already exists in this school
  let parentUser = null;
  if (student.parentUserId) {
    parentUser = await prisma.schoolUser.findFirst({
      where: { id: student.parentUserId, schoolId, role: SchoolRole.PARENT },
    });
  }

  if (!parentUser && cleanEmail) {
    parentUser = await prisma.schoolUser.findFirst({
      where: {
        schoolId,
        email: { equals: cleanEmail, mode: 'insensitive' },
      },
    });
  }

  if (!parentUser && normalizedDigits) {
    const candidates = await prisma.schoolUser.findMany({
      where: { schoolId, role: SchoolRole.PARENT },
    });
    parentUser =
      candidates.find((u) => {
        const uDigits = normalizePhone(u.phone);
        return uDigits && (uDigits === normalizedDigits || uDigits.endsWith(normalizedDigits) || normalizedDigits.endsWith(uDigits));
      }) || null;
  }

  const fallbackEmail = `${(student.studentCode || student.id.slice(0, 6)).toLowerCase()}@parent.smartedu.local`;
  if (!parentUser && !cleanEmail && !normalizedDigits) {
    parentUser = await prisma.schoolUser.findFirst({
      where: { schoolId, email: fallbackEmail },
    });
  }

  let generatedCredentials: {
    loginId: string;
    email: string;
    phone?: string;
    password: string;
    isNewAccount: boolean;
  } | null = null;

  if (!parentUser) {
    const rawPassword =
      customPassword?.trim() || `Par@${Math.floor(1000 + Math.random() * 9000)}`;
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const derivedEmail =
      cleanEmail ||
      (normalizedDigits
        ? `parent.${normalizedDigits.replace(/\D/g, '') || student.id.slice(0, 6)}@parent.smartedu.local`
        : fallbackEmail);

    parentUser = await prisma.schoolUser.create({
      data: {
        schoolId,
        email: derivedEmail,
        fullName: student.parentName?.trim() || 'Student Parent',
        phone: cleanPhone || null,
        passwordHash,
        role: SchoolRole.PARENT,
        status: UserStatus.ACTIVE,
      },
    });

    generatedCredentials = {
      loginId: cleanPhone || derivedEmail,
      email: derivedEmail,
      phone: cleanPhone || undefined,
      password: rawPassword,
      isNewAccount: true,
    };
  } else if (parentUser.role === SchoolRole.PARENT) {
    if (customPassword?.trim()) {
      const passwordHash = await bcrypt.hash(customPassword.trim(), 12);
      await prisma.schoolUser.update({
        where: { id: parentUser.id },
        data: { passwordHash },
      });
    }
    generatedCredentials = {
      loginId: parentUser.phone || parentUser.email,
      email: parentUser.email,
      phone: parentUser.phone || undefined,
      password: customPassword?.trim() || '(Existing parent password)',
      isNewAccount: false,
    };
  }

  // Only link students if this user is a PARENT (don't overwrite staff role accounts)
  if (parentUser.role === SchoolRole.PARENT) {
    await prisma.student.update({
      where: { id: student.id },
      data: { parentUserId: parentUser.id },
    });

    // Also link any existing sibling students in the same school matching email or phone
    if (cleanEmail) {
      await prisma.student.updateMany({
        where: {
          schoolId,
          parentEmail: { equals: cleanEmail, mode: 'insensitive' },
          parentUserId: null,
        },
        data: { parentUserId: parentUser.id },
      });
    }
    if (normalizedDigits) {
      const allSchoolStudents = await prisma.student.findMany({
        where: { schoolId, parentUserId: null, parentPhone: { not: null } },
        select: { id: true, parentPhone: true },
      });
      const siblingIds = allSchoolStudents
        .filter((s) => {
          const d = normalizePhone(s.parentPhone);
          return d && (d === normalizedDigits || d.endsWith(normalizedDigits) || normalizedDigits.endsWith(d));
        })
        .map((s) => s.id);
      if (siblingIds.length > 0) {
        await prisma.student.updateMany({
          where: { id: { in: siblingIds } },
          data: { parentUserId: parentUser.id },
        });
      }
    }
  }

  return {
    parentUserId: parentUser.id,
    generatedCredentials,
  };
}

export class ParentPortalService {
  async findParentStudents(schoolId: string, userId: string, userEmail?: string, userPhone?: string) {
    const userRecord = await prisma.schoolUser.findFirst({
      where: { id: userId, schoolId },
      select: { id: true, email: true, phone: true, fullName: true },
    });

    const emailToMatch = (userEmail || userRecord?.email || '').trim().toLowerCase();
    const phoneDigits = normalizePhone(userPhone || userRecord?.phone);

    const allStudents = await prisma.student.findMany({
      where: { schoolId, status: 'ACTIVE' },
      include: {
        class: { select: { id: true, name: true, code: true } },
        section: { select: { id: true, name: true } },
      },
      orderBy: [{ class: { code: 'asc' } }, { firstName: 'asc' }],
    });

    return allStudents.filter((stu) => {
      if (stu.parentUserId === userId) return true;
      if (emailToMatch && !emailToMatch.endsWith('@parent.smartedu.local') && stu.parentEmail) {
        if (stu.parentEmail.trim().toLowerCase() === emailToMatch) return true;
      }
      if (phoneDigits && stu.parentPhone) {
        const sDigits = normalizePhone(stu.parentPhone);
        if (sDigits && (sDigits === phoneDigits || sDigits.endsWith(phoneDigits) || phoneDigits.endsWith(sDigits))) {
          return true;
        }
      }
      return false;
    });
  }

  async getDashboard(schoolId: string, userId: string, userEmail?: string, userPhone?: string) {
    const [school, parentUser, childrenRows, upcomingEvents] = await Promise.all([
      prisma.school.findUnique({
        where: { id: schoolId },
        select: {
          id: true,
          name: true,
          code: true,
          board: true,
          profile: {
            select: {
              officialEmail: true,
              primaryPhone: true,
              address: true,
              city: true,
              state: true,
            },
          },
        },
      }),
      prisma.schoolUser.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, phone: true, role: true, status: true },
      }),
      this.findParentStudents(schoolId, userId, userEmail, userPhone),
      prisma.academicEvent.findMany({
        where: {
          schoolId,
          startDate: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          targetAudience: { in: ['ALL', 'PARENTS', 'STUDENTS'] },
        },
        orderBy: { startDate: 'asc' },
        take: 6,
      }),
    ]);

    const children = await Promise.all(
      childrenRows.map(async (child) => {
        const [attendances, marks, fees, homeworkCount, classTeacherAlloc] = await Promise.all([
          prisma.studentAttendance.findMany({
            where: { schoolId, studentId: child.id },
            include: {
              session: {
                select: { date: true },
              },
            },
            orderBy: { session: { date: 'desc' } },
          }),
          prisma.studentMarks.findMany({
            where: { schoolId, studentId: child.id },
            include: {
              examSubject: {
                include: {
                  exam: { select: { id: true, name: true, type: true, startDate: true } },
                  subject: { select: { id: true, name: true, code: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.studentFee.findMany({
            where: { schoolId, studentId: child.id },
            select: { amount: true, paidAmount: true, balanceAmount: true, status: true },
          }),
          child.classId
            ? prisma.homework.count({
                where: {
                  schoolId,
                  classId: child.classId,
                  ...(child.sectionId ? { sectionId: child.sectionId } : {}),
                  dueDate: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
                },
              })
            : Promise.resolve(0),
          child.classId
            ? prisma.teacherAllocation.findFirst({
                where: {
                  schoolId,
                  classId: child.classId,
                  ...(child.sectionId ? { sectionId: child.sectionId } : {}),
                  isClassTeacher: true,
                },
                include: {
                  teacher: {
                    select: { id: true, firstName: true, lastName: true, teacherCode: true, email: true, phone: true },
                  },
                },
              })
            : Promise.resolve(null),
        ]);

        const totalSessions = attendances.length;
        const presentCount = attendances.filter(
          (a) => a.status === AttendanceStatus.PRESENT || a.status === AttendanceStatus.LATE
        ).length;
        const absentCount = attendances.filter((a) => a.status === AttendanceStatus.ABSENT).length;
        const lateCount = attendances.filter((a) => a.status === AttendanceStatus.LATE).length;
        const attendancePercentage =
          totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 0;

        let totalObtained = 0;
        let totalMax = 0;
        marks.forEach((m) => {
          totalObtained += m.marksObtained;
          totalMax += m.examSubject?.maxMarks || 100;
        });
        const averagePercentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

        const totalFeeAmount = fees.reduce((acc, f) => acc + f.amount, 0);
        const paidFeeAmount = fees.reduce((acc, f) => acc + f.paidAmount, 0);
        const balanceFeeAmount = fees.reduce((acc, f) => acc + f.balanceAmount, 0);

        return {
          id: child.id,
          studentCode: child.studentCode,
          admissionNo: child.admissionNo,
          firstName: child.firstName,
          lastName: child.lastName,
          fullName: `${child.firstName} ${child.lastName}`.trim(),
          gender: child.gender,
          dob: child.dob,
          bloodGroup: child.bloodGroup,
          parentName: child.parentName,
          parentPhone: child.parentPhone,
          parentEmail: child.parentEmail,
          class: child.class,
          section: child.section,
          classTeacher: classTeacherAlloc?.teacher || null,
          attendanceSummary: {
            totalSessions,
            presentCount,
            absentCount,
            lateCount,
            percentage: attendancePercentage,
            recentLogs: attendances.slice(0, 7).map((a) => ({
              id: a.id,
              date: a.session?.date,
              status: a.status,
              remarks: a.remarks,
            })),
          },
          marksSummary: {
            totalRecords: marks.length,
            averagePercentage,
            latestMarks: marks.slice(0, 4).map((m) => ({
              id: m.id,
              subjectName: m.examSubject?.subject?.name || 'Subject',
              examName: m.examSubject?.exam?.name || 'Exam',
              marksObtained: m.marksObtained,
              maxMarks: m.examSubject?.maxMarks || 100,
              grade: m.grade,
            })),
          },
          homeworkSummary: {
            activeCount: homeworkCount,
          },
          feesSummary: {
            totalAmount: totalFeeAmount,
            paidAmount: paidFeeAmount,
            balanceAmount: balanceFeeAmount,
          },
        };
      })
    );

    return {
      school,
      parent: parentUser,
      children,
      upcomingEvents,
    };
  }

  async getChildDetails(schoolId: string, userId: string, studentId: string, userEmail?: string, userPhone?: string) {
    const linkedChildren = await this.findParentStudents(schoolId, userId, userEmail, userPhone);
    const matchedChild = linkedChildren.find((c) => c.id === studentId);
    if (!matchedChild) {
      throw new Error('Forbidden: Student profile is not linked to this parent account');
    }

    const [
      student,
      attendances,
      marks,
      fees,
      certificates,
      documents,
      allocations,
      timetable,
      homework,
    ] = await Promise.all([
      prisma.student.findUnique({
        where: { id: studentId },
        include: {
          class: true,
          section: true,
        },
      }),
      prisma.studentAttendance.findMany({
        where: { schoolId, studentId },
        include: {
          session: {
            include: {
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
        orderBy: { session: { date: 'desc' } },
      }),
      prisma.studentMarks.findMany({
        where: { schoolId, studentId },
        include: {
          examSubject: {
            include: {
              exam: true,
              subject: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.studentFee.findMany({
        where: { schoolId, studentId },
        include: {
          feeStructure: {
            include: { category: true, academicYear: true },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.certificate.findMany({
        where: { schoolId, studentId },
        orderBy: { issueDate: 'desc' },
      }),
      prisma.studentDocument.findMany({
        where: { schoolId, studentId },
        orderBy: { createdAt: 'desc' },
      }),
      matchedChild.classId
        ? prisma.teacherAllocation.findMany({
            where: {
              schoolId,
              classId: matchedChild.classId,
              ...(matchedChild.sectionId ? { sectionId: matchedChild.sectionId } : {}),
            },
            include: {
              teacher: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  teacherCode: true,
                  designation: true,
                  email: true,
                  phone: true,
                },
              },
              subject: { select: { id: true, name: true, code: true } },
            },
          })
        : Promise.resolve([]),
      matchedChild.classId
        ? prisma.timetablePeriod.findMany({
            where: {
              schoolId,
              classId: matchedChild.classId,
              ...(matchedChild.sectionId ? { sectionId: matchedChild.sectionId } : {}),
            },
            include: {
              subject: { select: { id: true, name: true, code: true } },
              teacher: { select: { id: true, firstName: true, lastName: true, teacherCode: true } },
            },
            orderBy: [{ dayOfWeek: 'asc' }, { periodNumber: 'asc' }],
          })
        : Promise.resolve([]),
      matchedChild.classId
        ? prisma.homework.findMany({
            where: {
              schoolId,
              classId: matchedChild.classId,
              ...(matchedChild.sectionId ? { sectionId: matchedChild.sectionId } : {}),
            },
            include: {
              subject: { select: { name: true, code: true } },
              teacher: { select: { firstName: true, lastName: true } },
              submissions: {
                where: { studentId },
              },
            },
            orderBy: { dueDate: 'desc' },
            take: 25,
          })
        : Promise.resolve([]),
    ]);

    const totalSessions = attendances.length;
    const presentCount = attendances.filter(
      (a) => a.status === AttendanceStatus.PRESENT || a.status === AttendanceStatus.LATE
    ).length;
    const absentCount = attendances.filter((a) => a.status === AttendanceStatus.ABSENT).length;
    const lateCount = attendances.filter((a) => a.status === AttendanceStatus.LATE).length;
    const percentage = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 0;

    // Group marks by Exam
    const examGroupsMap = new Map<string, any>();
    let grandObtained = 0;
    let grandMax = 0;

    for (const m of marks) {
      const exam = m.examSubject?.exam;
      const examId = exam?.id || 'general';
      const maxMarks = m.examSubject?.maxMarks || 100;
      const passMarks = m.examSubject?.passMarks || 35;

      grandObtained += m.marksObtained;
      grandMax += maxMarks;

      if (!examGroupsMap.has(examId)) {
        examGroupsMap.set(examId, {
          examId,
          examName: exam?.name || 'Assessment',
          examType: exam?.type || 'EXAM',
          startDate: exam?.startDate || m.createdAt,
          totalObtained: 0,
          totalMax: 0,
          subjects: [],
        });
      }

      const grp = examGroupsMap.get(examId);
      grp.totalObtained += m.marksObtained;
      grp.totalMax += maxMarks;
      grp.subjects.push({
        id: m.id,
        subjectName: m.examSubject?.subject?.name || 'Subject',
        subjectCode: m.examSubject?.subject?.code || '',
        marksObtained: m.marksObtained,
        maxMarks,
        passMarks,
        percentage: maxMarks > 0 ? Math.round((m.marksObtained / maxMarks) * 100) : 0,
        passed: m.marksObtained >= passMarks,
        grade: m.grade,
        status: m.status,
        remarks: m.remarks,
      });
    }

    const exams = Array.from(examGroupsMap.values()).map((grp) => ({
      ...grp,
      percentage: grp.totalMax > 0 ? Math.round((grp.totalObtained / grp.totalMax) * 100) : 0,
    }));

    const totalFees = fees.reduce((acc, f) => acc + f.amount, 0);
    const paidFees = fees.reduce((acc, f) => acc + f.paidAmount, 0);
    const balanceFees = fees.reduce((acc, f) => acc + f.balanceAmount, 0);

    return {
      student: {
        ...student,
        fullName: `${student?.firstName || ''} ${student?.lastName || ''}`.trim(),
        classTeacher: allocations.find((a) => a.isClassTeacher)?.teacher || null,
        subjectTeachers: allocations.map((a) => ({
          subjectName: a.subject?.name,
          teacherName: `${a.teacher?.firstName || ''} ${a.teacher?.lastName || ''}`.trim(),
          teacherCode: a.teacher?.teacherCode,
          designation: a.teacher?.designation,
          phone: a.teacher?.phone,
          isClassTeacher: a.isClassTeacher,
        })),
      },
      attendance: {
        summary: {
          totalSessions,
          presentCount,
          absentCount,
          lateCount,
          percentage,
        },
        history: attendances.map((a) => ({
          id: a.id,
          date: a.session?.date || a.createdAt,
          className: a.session?.class?.name,
          sectionName: a.session?.section?.name,
          status: a.status,
          remarks: a.remarks,
        })),
      },
      marks: {
        overallPercentage: grandMax > 0 ? Math.round((grandObtained / grandMax) * 100) : 0,
        totalObtained: grandObtained,
        totalMax: grandMax,
        exams,
      },
      timetable,
      homework: homework.map((h) => ({
        id: h.id,
        title: h.title,
        description: h.description,
        dueDate: h.dueDate,
        subjectName: h.subject?.name,
        teacherName: `${h.teacher?.firstName || ''} ${h.teacher?.lastName || ''}`.trim(),
        submitted: h.submissions.length > 0,
        submission: h.submissions[0] || null,
      })),
      fees: {
        summary: {
          totalAmount: totalFees,
          paidAmount: paidFees,
          balanceAmount: balanceFees,
        },
        items: fees,
      },
      certificates,
      documents,
    };
  }
}

export const parentPortalService = new ParentPortalService();
