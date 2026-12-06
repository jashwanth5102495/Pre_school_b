import { prisma } from '../config/database';
import { LeaveStatus, MarksStatus, AttendanceStatus } from '@prisma/client';
import { broadcastToSuperAdmins, broadcastToTenant } from '../sockets';
import { hierarchyService } from './hierarchy.service';

export class HeadMasterService {
  async getDashboard(schoolId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [
      classesCount,
      sectionsCount,
      teachersCount,
      pendingLeavesCount,
      pendingMarksCount,
      todaySessions,
      upcomingExams,
      upcomingEvents,
    ] = await Promise.all([
      prisma.schoolClass.count({ where: { schoolId } }),
      prisma.schoolSection.count({ where: { schoolId } }),
      prisma.teacher.count({ where: { schoolId, status: 'ACTIVE' } }),
      prisma.leaveApplication.count({ where: { schoolId, status: LeaveStatus.PENDING } }),
      prisma.marksSubmission.count({ where: { schoolId, status: MarksStatus.SUBMITTED } }),
      prisma.attendanceSession.findMany({
        where: { schoolId, date: { gte: today, lt: tomorrow } },
        include: {
          class: true,
          section: true,
          records: { select: { status: true } },
        },
      }),
      prisma.examination.findMany({
        where: { schoolId },
        orderBy: { startDate: 'asc' },
        take: 3,
      }),
      prisma.academicEvent.findMany({
        where: { schoolId, startDate: { gte: today } },
        orderBy: { startDate: 'asc' },
        take: 4,
      }),
    ]);

    let totalStudentsMarked = 0;
    let totalStudentsPresent = 0;
    for (const session of todaySessions) {
      totalStudentsMarked += session.records.length;
      totalStudentsPresent += session.records.filter(
        (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE
      ).length;
    }

    const overallAttendancePct =
      totalStudentsMarked > 0 ? Math.round((totalStudentsPresent / totalStudentsMarked) * 100) : 0;

    return {
      summary: {
        classesCount,
        sectionsCount,
        teachersCount,
        pendingLeavesCount,
        pendingMarksCount,
        overallAttendancePct,
        sessionsMarkedToday: todaySessions.length,
      },
      todaySessions: todaySessions.map((s) => ({
        sessionId: s.id,
        className: s.class.name,
        sectionName: s.section.name,
        total: s.records.length,
        present: s.records.filter((r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE).length,
      })),
      upcomingExams,
      upcomingEvents,
    };
  }

  // Teacher Leaves
  async getLeaveApplications(schoolId: string, status?: LeaveStatus) {
    const where: any = { schoolId };
    if (status) where.status = status;

    return prisma.leaveApplication.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        teacher: { select: { id: true, firstName: true, lastName: true, teacherCode: true, designation: true } },
        leaveType: true,
        substituteTeacher: { select: { id: true, firstName: true, lastName: true, teacherCode: true } },
      },
    });
  }

  async reviewLeaveApplication(
    schoolId: string,
    leaveId: string,
    reviewerId: string,
    data: { action: 'APPROVE' | 'REJECT'; substituteTeacherId?: string; rejectionReason?: string }
  ) {
    const leave = await prisma.leaveApplication.findFirst({
      where: { id: leaveId, schoolId },
      include: { leaveType: true },
    });

    if (!leave) throw new Error('Leave application not found');
    if (leave.status !== LeaveStatus.PENDING) throw new Error('Leave application has already been processed');

    const isApproved = data.action === 'APPROVE';
    const status = isApproved ? LeaveStatus.APPROVED : LeaveStatus.REJECTED;

    const updated = await prisma.leaveApplication.update({
      where: { id: leaveId },
      data: {
        status,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        substituteTeacherId: data.substituteTeacherId || leave.substituteTeacherId,
        rejectionReason: !isApproved ? data.rejectionReason || 'Rejected by administration' : null,
      },
      include: { teacher: true, leaveType: true },
    });

    // If approved, update teacher's leave balance
    if (isApproved) {
      const diffTime = Math.abs(new Date(leave.endDate).getTime() - new Date(leave.startDate).getTime());
      const daysCount = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      await prisma.leaveBalance.updateMany({
        where: {
          schoolId,
          teacherId: leave.teacherId,
          leaveTypeId: leave.leaveTypeId,
        },
        data: {
          usedDays: { increment: daysCount },
        },
      });
    }

    broadcastToTenant(schoolId, 'leave:updated', { schoolId, leaveId });
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    return updated;
  }

  // Classes & Sections
  async getClassesAndSections(schoolId: string) {
    return prisma.schoolClass.findMany({
      where: { schoolId },
      include: {
        sections: {
          include: {
            _count: { select: { students: true } },
          },
        },
        classSubjects: {
          include: { subject: true },
        },
      },
      orderBy: { code: 'asc' },
    });
  }

  async createClass(schoolId: string, data: { name: string; code: string; sections?: string[] }) {
    const code = (data.code || data.name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'CLS').trim();
    const sectionNames = data.sections && data.sections.length > 0 ? data.sections : ['Section A'];

    const created = await prisma.schoolClass.create({
      data: {
        schoolId,
        name: data.name.trim(),
        code,
        sections: {
          create: sectionNames.map((sName) => ({
            schoolId,
            name: sName.trim() || 'Section A',
            capacity: 40,
          })),
        },
      },
      include: {
        sections: true,
      },
    });

    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    broadcastToSuperAdmins('hierarchy:updated', { schoolId });
    return created;
  }

  async createSection(schoolId: string, data: { classId: string; name: string; capacity?: number }) {
    const created = await prisma.schoolSection.create({
      data: {
        schoolId,
        classId: data.classId,
        name: data.name,
        capacity: data.capacity || 40,
      },
    });
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    broadcastToSuperAdmins('hierarchy:updated', { schoolId });
    return created;
  }

  async deleteClass(schoolId: string, classId: string, actor?: any) {
    const deleted = await hierarchyService.deleteClass(schoolId, classId, actor);
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    broadcastToSuperAdmins('hierarchy:updated', { schoolId });
    return deleted;
  }

  // Teacher Allocations
  async getAllocations(schoolId: string) {
    let [allocations, teachers, classes, subjects] = await Promise.all([
      prisma.teacherAllocation.findMany({
        where: { schoolId },
        include: {
          teacher: true,
          class: true,
          section: true,
          subject: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.teacher.findMany({
        where: { schoolId, status: 'ACTIVE' },
        orderBy: { firstName: 'asc' },
      }),
      prisma.schoolClass.findMany({
        where: { schoolId },
        include: { sections: true },
        orderBy: { code: 'asc' },
      }),
      prisma.subject.findMany({
        where: { schoolId },
        orderBy: { name: 'asc' },
      }),
    ]);

    if (subjects.length === 0) {
      const defaults = [
        { name: 'General Studies', code: 'GEN', category: 'CORE' },
        { name: 'Mathematics', code: 'MATH', category: 'CORE' },
        { name: 'English', code: 'ENG', category: 'CORE' },
        { name: 'Science', code: 'SCI', category: 'CORE' },
        { name: 'Social Studies', code: 'SOC', category: 'CORE' },
      ];
      for (const sub of defaults) {
        await prisma.subject
          .create({ data: { schoolId, ...sub } })
          .catch(() => null);
      }
      subjects = await prisma.subject.findMany({
        where: { schoolId },
        orderBy: { name: 'asc' },
      });
    }

    return { allocations, teachers, classes, subjects };
  }

  async createAllocation(schoolId: string, data: any) {
    if (!data.teacherId || !data.classId) {
      throw new Error('teacherId and classId are required');
    }

    let sectionId = data.sectionId;
    if (!sectionId) {
      const existingSec = await prisma.schoolSection.findFirst({
        where: { schoolId, classId: data.classId },
        orderBy: { name: 'asc' },
      });
      if (existingSec) {
        sectionId = existingSec.id;
      } else {
        const createdSec = await prisma.schoolSection.create({
          data: { schoolId, classId: data.classId, name: 'Section A', capacity: 40 },
        });
        sectionId = createdSec.id;
      }
    }

    let subjectId = data.subjectId;
    if (!subjectId) {
      let firstSubj = await prisma.subject.findFirst({ where: { schoolId } });
      if (!firstSubj) {
        firstSubj = await prisma.subject.create({
          data: { schoolId, name: 'General Studies', code: 'GEN', category: 'CORE' },
        });
      }
      subjectId = firstSubj.id;
    }

    // Check if class teacher already exists for this class & section
    if (data.isClassTeacher) {
      await prisma.teacherAllocation.updateMany({
        where: {
          schoolId,
          classId: data.classId,
          sectionId,
          isClassTeacher: true,
        },
        data: { isClassTeacher: false },
      });
    }

    const created = await prisma.teacherAllocation.create({
      data: {
        schoolId,
        teacherId: data.teacherId,
        classId: data.classId,
        sectionId,
        subjectId,
        isClassTeacher: !!data.isClassTeacher,
      },
      include: {
        teacher: true,
        class: true,
        section: true,
        subject: true,
      },
    });

    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    broadcastToSuperAdmins('hierarchy:updated', { schoolId });
    return created;
  }

  async deleteAllocation(schoolId: string, id: string) {
    const existing = await prisma.teacherAllocation.findFirst({
      where: { id, schoolId },
    });
    if (!existing) throw new Error('Allocation not found');

    const deleted = await prisma.teacherAllocation.delete({ where: { id } });
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    broadcastToSuperAdmins('hierarchy:updated', { schoolId });
    return deleted;
  }

  // Timetable with Conflict Detection
  async getTimetable(
    schoolId: string,
    query: { classId?: string; sectionId?: string; teacherId?: string; academicYearId?: string }
  ) {
    const where: any = { schoolId };
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    if (query.classId) where.classId = query.classId;
    if (query.sectionId) where.sectionId = query.sectionId;
    if (query.teacherId) where.teacherId = query.teacherId;

    return prisma.timetablePeriod.findMany({
      where,
      include: {
        class: true,
        section: true,
        subject: true,
        teacher: true,
      },
      orderBy: [{ dayOfWeek: 'asc' }, { periodNumber: 'asc' }],
    });
  }

  async createTimetablePeriod(schoolId: string, data: any) {
    const {
      academicYearId,
      classId,
      sectionId,
      dayOfWeek,
      periodNumber,
      startTime,
      endTime,
      subjectId,
      teacherId,
      classroom,
      isBreak,
    } = data;

    // Check Academic Year
    let targetYearId = academicYearId;
    if (!targetYearId) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { schoolId, isCurrent: true },
      });
      targetYearId = currentYear?.id;
    }

    if (!targetYearId) throw new Error('No active academic year found');

    if (!isBreak) {
      // 1. Conflict Check: Class & Section already scheduled
      const classClash = await prisma.timetablePeriod.findFirst({
        where: {
          schoolId,
          academicYearId: targetYearId,
          classId,
          sectionId,
          dayOfWeek,
          periodNumber,
        },
        include: { subject: true },
      });

      if (classClash) {
        throw new Error(
          `Schedule Conflict: Class & Section already has Period ${periodNumber} scheduled (${classClash.subject?.name || 'Assigned'}).`
        );
      }

      // 2. Conflict Check: Teacher clash
      if (teacherId) {
        const teacherClash = await prisma.timetablePeriod.findFirst({
          where: {
            schoolId,
            academicYearId: targetYearId,
            teacherId,
            dayOfWeek,
            periodNumber,
          },
          include: { class: true, section: true },
        });

        if (teacherClash) {
          throw new Error(
            `Teacher Conflict: Teacher is already teaching ${teacherClash.class.name} (${teacherClash.section.name}) during Period ${periodNumber} on ${dayOfWeek}.`
          );
        }
      }

      // 3. Conflict Check: Classroom clash
      if (classroom) {
        const roomClash = await prisma.timetablePeriod.findFirst({
          where: {
            schoolId,
            academicYearId: targetYearId,
            classroom,
            dayOfWeek,
            periodNumber,
          },
          include: { class: true, section: true },
        });

        if (roomClash) {
          throw new Error(
            `Classroom Conflict: Room "${classroom}" is already booked by ${roomClash.class.name} (${roomClash.section.name}) during Period ${periodNumber}.`
          );
        }
      }
    }

    const created = await prisma.timetablePeriod.create({
      data: {
        schoolId,
        academicYearId: targetYearId,
        classId,
        sectionId,
        dayOfWeek,
        periodNumber,
        startTime,
        endTime,
        subjectId: subjectId || null,
        teacherId: teacherId || null,
        classroom: classroom || null,
        isBreak: !!isBreak,
      },
      include: {
        class: true,
        section: true,
        subject: true,
        teacher: true,
      },
    });
    broadcastToTenant(schoolId, 'timetable:updated', { schoolId });
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    return created;
  }

  async deleteTimetablePeriod(schoolId: string, id: string) {
    const existing = await prisma.timetablePeriod.findFirst({
      where: { id, schoolId },
    });
    if (!existing) throw new Error('Timetable period not found');

    const deleted = await prisma.timetablePeriod.delete({ where: { id } });
    broadcastToTenant(schoolId, 'timetable:updated', { schoolId });
    broadcastToTenant(schoolId, 'hierarchy:updated', { schoolId });
    return deleted;
  }

  // Attendance Supervision
  async getAttendanceSupervision(schoolId: string, dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    targetDate.setHours(0, 0, 0, 0);
    const nextDate = new Date(targetDate);
    nextDate.setDate(nextDate.getDate() + 1);

    const [allSections, recordedSessions] = await Promise.all([
      prisma.schoolSection.findMany({
        where: { schoolId },
        include: {
          class: true,
          _count: { select: { students: true } },
        },
      }),
      prisma.attendanceSession.findMany({
        where: {
          schoolId,
          date: { gte: targetDate, lt: nextDate },
        },
        include: {
          class: true,
          section: true,
          records: { select: { status: true } },
        },
      }),
    ]);

    const recordedMap = new Map();
    recordedSessions.forEach((s) => {
      recordedMap.set(`${s.classId}_${s.sectionId}`, s);
    });

    const report = allSections.map((sec) => {
      const session = recordedMap.get(`${sec.classId}_${sec.id}`);
      if (session) {
        const present = session.records.filter(
          (r: any) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE
        ).length;
        const absent = session.records.filter((r: any) => r.status === AttendanceStatus.ABSENT).length;
        const total = session.records.length;
        return {
          sectionId: sec.id,
          classId: sec.classId,
          className: sec.class.name,
          sectionName: sec.name,
          isMarked: true,
          totalStudents: total,
          present,
          absent,
          attendancePct: total > 0 ? Math.round((present / total) * 100) : 0,
        };
      } else {
        return {
          sectionId: sec.id,
          classId: sec.classId,
          className: sec.class.name,
          sectionName: sec.name,
          isMarked: false,
          totalStudents: sec._count.students,
          present: 0,
          absent: 0,
          attendancePct: 0,
        };
      }
    });

    return {
      date: targetDate,
      totalSections: allSections.length,
      markedSections: recordedSessions.length,
      missingSections: allSections.length - recordedSessions.length,
      report,
    };
  }

  // Marks Moderation
  async getMarksSubmissions(schoolId: string, status?: MarksStatus) {
    const where: any = { schoolId };
    if (status) where.status = status;

    return prisma.marksSubmission.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      include: {
        teacher: { select: { id: true, firstName: true, lastName: true, teacherCode: true } },
        examSubject: {
          include: {
            exam: true,
            class: true,
            subject: true,
            _count: { select: { studentMarks: true } },
          },
        },
      },
    });
  }

  async getSubmissionDetails(schoolId: string, submissionId: string) {
    const submission = await prisma.marksSubmission.findFirst({
      where: { id: submissionId, schoolId },
      include: {
        teacher: true,
        examSubject: {
          include: {
            exam: true,
            class: true,
            subject: true,
            studentMarks: {
              include: {
                student: { select: { id: true, studentCode: true, firstName: true, lastName: true, admissionNo: true } },
              },
              orderBy: { student: { studentCode: 'asc' } },
            },
          },
        },
      },
    });

    if (!submission) throw new Error('Submission not found');
    return submission;
  }

  async reviewMarksSubmission(
    schoolId: string,
    submissionId: string,
    reviewerId: string,
    data: { action: 'APPROVE' | 'REJECT'; comments?: string }
  ) {
    const submission = await prisma.marksSubmission.findFirst({
      where: { id: submissionId, schoolId },
    });

    if (!submission) throw new Error('Submission not found');

    const isApproved = data.action === 'APPROVE';
    const newStatus = isApproved ? MarksStatus.APPROVED : MarksStatus.DRAFT;

    const updated = await prisma.marksSubmission.update({
      where: { id: submissionId },
      data: {
        status: newStatus,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        comments: data.comments || null,
      },
    });

    // If approved, publish the student marks; if rejected, revert to DRAFT for revision
    await prisma.studentMarks.updateMany({
      where: {
        schoolId,
        examSubjectId: submission.examSubjectId,
      },
      data: {
        status: isApproved ? MarksStatus.PUBLISHED : MarksStatus.DRAFT,
      },
    });

    broadcastToTenant(schoolId, 'marks:updated', { schoolId, submissionId });
    return updated;
  }
}

export const headMasterService = new HeadMasterService();
