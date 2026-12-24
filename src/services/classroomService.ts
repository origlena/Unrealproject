import {
  storeCreate,
  storeGet,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import {
  Classroom,
  ClassroomEnrollment,
  ClassroomAssignment,
  ClassroomFeedback,
  ClassroomStudentProgressItem,
  ClassroomAnalytics,
  StudentAssignmentProgress,
  SubmissionStatus,
} from '../types';
import { learningService } from './learningService';
import { certificateService } from './certificateService';

const CLASSROOMS_COLLECTION = 'classrooms';
const ENROLLMENTS_COLLECTION = 'classroom_enrollments';
const ASSIGNMENTS_COLLECTION = 'classroom_assignments';
const FEEDBACK_COLLECTION = 'classroom_feedback';

/**
 * Generates an unambiguous join code in format: CL-XXXXXX
 */
export function generateClassroomJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * chars.length);
    code += chars[idx];
  }
  return `CL-${code}`;
}

const mapClassroom = (data: any): Classroom => ({
  id: data.id,
  ownerEducatorId: data.ownerEducatorId || '',
  educatorName: data.educatorName || 'Educator',
  educatorEmail: data.educatorEmail || undefined,
  name: data.name || '',
  description: data.description || '',
  gradeLevel: data.gradeLevel || '',
  focus: data.focus || '',
  session: data.session || '',
  joinCode: data.joinCode || '',
  status: data.status || 'active',
  startDate: data.startDate || undefined,
  endDate: data.endDate || undefined,
  studentCount: Number(data.studentCount) || 0,
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

const mapEnrollment = (data: any): ClassroomEnrollment => ({
  id: data.id,
  classroomId: data.classroomId || '',
  studentUserId: data.studentUserId || '',
  studentName: data.studentName || 'Student',
  studentAvatarColor: data.studentAvatarColor || undefined,
  joinedAt: data.joinedAt || new Date().toISOString(),
  status: data.status || 'active',
});

const mapAssignment = (data: any): ClassroomAssignment => ({
  id: data.id,
  classroomId: data.classroomId || '',
  projectId: data.projectId || '',
  projectTitle: data.projectTitle || '',
  projectSlug: data.projectSlug || '',
  instructions: data.instructions || '',
  assignedBy: data.assignedBy || '',
  assignedAt: data.assignedAt || new Date().toISOString(),
  dueDate: data.dueDate || undefined,
  status: data.status || 'active',
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

const mapFeedback = (data: any): ClassroomFeedback => ({
  id: data.id,
  classroomId: data.classroomId || '',
  assignmentId: data.assignmentId || '',
  projectId: data.projectId || '',
  studentUserId: data.studentUserId || '',
  submissionId: data.submissionId || '',
  educatorId: data.educatorId || '',
  educatorName: data.educatorName || 'Educator',
  feedbackText: data.feedbackText || '',
  reviewAction: data.reviewAction || 'approved',
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

export const classroomService = {
  // =========================================================================
  // CLASSROOM CRUD
  // =========================================================================

  async createClassroom(params: {
    ownerEducatorId: string;
    educatorName: string;
    educatorEmail?: string;
    name: string;
    description: string;
    gradeLevel: string;
    focus: string;
    session: string;
    startDate?: string;
    endDate?: string;
  }): Promise<Classroom> {
    const existingList = await storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true });
    const existingCodes = new Set(
      existingList.map((c) => String(c.joinCode || '').toUpperCase())
    );

    let joinCode = generateClassroomJoinCode();
    let attempts = 0;
    while (existingCodes.has(joinCode) && attempts < 10) {
      attempts++;
      joinCode = generateClassroomJoinCode();
    }

    const nowIso = new Date().toISOString();
    const created = await storeCreate<any>(CLASSROOMS_COLLECTION, {
      ownerEducatorId: params.ownerEducatorId,
      educatorName: params.educatorName,
      educatorEmail: params.educatorEmail || '',
      name: params.name.trim(),
      description: params.description.trim(),
      gradeLevel: params.gradeLevel.trim(),
      focus: params.focus.trim(),
      session: params.session.trim(),
      joinCode,
      status: 'active',
      startDate: params.startDate || '',
      endDate: params.endDate || '',
      studentCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return mapClassroom(created);
  },

  async getClassroomById(classroomId: string): Promise<Classroom | null> {
    if (!classroomId) return null;
    try {
      const data = await storeGet<any>(CLASSROOMS_COLLECTION, classroomId, { authRequired: true });
      return data ? mapClassroom(data) : null;
    } catch (error) {
      console.error('Error getting classroom:', error);
      return null;
    }
  },

  async getEducatorClassrooms(educatorId: string): Promise<Classroom[]> {
    if (!educatorId) return [];
    try {
      const items = await storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true });
      return items
        .map(mapClassroom)
        .filter((c) => c.ownerEducatorId === educatorId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting educator classrooms:', error);
      return [];
    }
  },

  async updateClassroom(
    classroomId: string,
    data: {
      name?: string;
      description?: string;
      gradeLevel?: string;
      focus?: string;
      session?: string;
      startDate?: string;
      endDate?: string;
    }
  ): Promise<void> {
    await storeUpdate(CLASSROOMS_COLLECTION, classroomId, {
      ...data,
      updatedAt: new Date().toISOString(),
    });
  },

  async archiveClassroom(classroomId: string): Promise<void> {
    await storeUpdate(CLASSROOMS_COLLECTION, classroomId, {
      status: 'archived',
      updatedAt: new Date().toISOString(),
    });
  },

  async reactivateClassroom(classroomId: string): Promise<void> {
    await storeUpdate(CLASSROOMS_COLLECTION, classroomId, {
      status: 'active',
      updatedAt: new Date().toISOString(),
    });
  },

  // =========================================================================
  // JOIN FLOW & ENROLLMENT
  // =========================================================================

  async previewClassroomByJoinCode(code: string): Promise<{
    classroomId: string;
    name: string;
    description: string;
    gradeLevel: string;
    focus: string;
    session: string;
    educatorName: string;
    status: string;
  }> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      throw new Error('Please enter a valid classroom join code.');
    }

    const items = await storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true });
    const match = items.find((c) => String(c.joinCode || '').toUpperCase() === cleanCode);
    if (!match) {
      throw new Error('No classroom found with code "' + cleanCode + '". Please check and try again.');
    }

    const classroom = mapClassroom(match);
    if (classroom.status === 'archived') {
      throw new Error(
        'This classroom is archived and is no longer accepting new student enrollments.'
      );
    }

    return {
      classroomId: classroom.id,
      name: classroom.name,
      description: classroom.description,
      gradeLevel: classroom.gradeLevel,
      focus: classroom.focus,
      session: classroom.session,
      educatorName: classroom.educatorName,
      status: classroom.status,
    };
  },

  async joinClassroomWithCode(
    studentUserId: string,
    studentName: string,
    joinCode: string,
    studentAvatarColor?: string
  ): Promise<{ classroom: Classroom; enrollment: ClassroomEnrollment }> {
    const cleanCode = joinCode.trim().toUpperCase();
    if (!studentUserId) {
      throw new Error('Student authentication is required to join a classroom.');
    }

    const items = await storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true });
    const match = items.find((c) => String(c.joinCode || '').toUpperCase() === cleanCode);
    if (!match) {
      throw new Error('Classroom not found for join code ' + cleanCode);
    }

    const classroom = mapClassroom(match);
    if (classroom.status === 'archived') {
      throw new Error('This classroom has been archived and is no longer accepting new students.');
    }

    if (classroom.ownerEducatorId === studentUserId) {
      throw new Error('You are the educator and owner of this classroom.');
    }

    const enrollmentDocId = `${classroom.id}_${studentUserId}`;
    const existingEnroll = await storeGet<any>(ENROLLMENTS_COLLECTION, enrollmentDocId, {
      authRequired: true,
    });
    if (existingEnroll && existingEnroll.status === 'active') {
      throw new Error('You are already enrolled in this classroom ("' + classroom.name + '").');
    }

    const nowIso = new Date().toISOString();
    const enrollmentData = {
      classroomId: classroom.id,
      studentUserId,
      studentName: studentName.trim() || 'Student Maker',
      studentAvatarColor: studentAvatarColor || '',
      joinedAt: nowIso,
      status: 'active',
    };

    const saved = await storeSet<any>(ENROLLMENTS_COLLECTION, enrollmentDocId, enrollmentData, true);
    return {
      classroom: { ...classroom, studentCount: classroom.studentCount + 1 },
      enrollment: mapEnrollment(saved),
    };
  },

  async getClassroomEnrollments(classroomId: string): Promise<ClassroomEnrollment[]> {
    if (!classroomId) return [];
    try {
      const items = await storeList<any>(ENROLLMENTS_COLLECTION, { authRequired: true });
      return items
        .map(mapEnrollment)
        .filter((e) => e.classroomId === classroomId && e.status === 'active');
    } catch (error) {
      console.error('Error getting classroom enrollments:', error);
      return [];
    }
  },

  async getStudentEnrollments(
    studentUserId: string
  ): Promise<Array<{ enrollment: ClassroomEnrollment; classroom: Classroom }>> {
    if (!studentUserId) return [];
    try {
      const [enrollItems, classroomItems] = await Promise.all([
        storeList<any>(ENROLLMENTS_COLLECTION, { authRequired: true }),
        storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true }),
      ]);
      const classroomMap = new Map(classroomItems.map((c) => [c.id, mapClassroom(c)]));
      const enrollments = enrollItems
        .map(mapEnrollment)
        .filter((e) => e.studentUserId === studentUserId && e.status === 'active');

      const results: Array<{ enrollment: ClassroomEnrollment; classroom: Classroom }> = [];
      for (const enroll of enrollments) {
        const cls = classroomMap.get(enroll.classroomId);
        if (cls) {
          results.push({ enrollment: enroll, classroom: cls });
        }
      }

      return results.sort(
        (a, b) => new Date(b.classroom.createdAt).getTime() - new Date(a.classroom.createdAt).getTime()
      );
    } catch (error) {
      console.error('Error getting student enrollments:', error);
      return [];
    }
  },

  // =========================================================================
  // PROJECT ASSIGNMENTS
  // =========================================================================

  async createAssignment(params: {
    classroomId: string;
    projectId: string;
    projectTitle: string;
    projectSlug: string;
    instructions: string;
    assignedBy: string;
    dueDate?: string;
  }): Promise<ClassroomAssignment> {
    const existingList = await this.getClassroomAssignments(params.classroomId);
    const duplicate = existingList.find(
      (a) => a.projectId === params.projectId && a.status === 'active'
    );
    if (duplicate) {
      throw new Error('This project is already actively assigned to this classroom.');
    }

    const nowIso = new Date().toISOString();
    const created = await storeCreate<any>(ASSIGNMENTS_COLLECTION, {
      classroomId: params.classroomId,
      projectId: params.projectId,
      projectTitle: params.projectTitle,
      projectSlug: params.projectSlug,
      instructions: params.instructions.trim(),
      assignedBy: params.assignedBy,
      assignedAt: nowIso,
      dueDate: params.dueDate || '',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return mapAssignment(created);
  },

  async getClassroomAssignments(classroomId: string): Promise<ClassroomAssignment[]> {
    if (!classroomId) return [];
    try {
      const items = await storeList<any>(ASSIGNMENTS_COLLECTION, { authRequired: true });
      return items
        .map(mapAssignment)
        .filter((a) => a.classroomId === classroomId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting classroom assignments:', error);
      return [];
    }
  },

  async updateAssignmentStatus(
    assignmentId: string,
    status: 'active' | 'closed'
  ): Promise<void> {
    await storeUpdate(ASSIGNMENTS_COLLECTION, assignmentId, {
      status,
      updatedAt: new Date().toISOString(),
    });
  },

  // =========================================================================
  // ROSTER & REAL PROGRESS INTEGRATION
  // =========================================================================

  async getClassroomRosterWithProgress(
    classroomId: string
  ): Promise<ClassroomStudentProgressItem[]> {
    if (!classroomId) return [];
    try {
      const [enrollments, assignments] = await Promise.all([
        this.getClassroomEnrollments(classroomId),
        this.getClassroomAssignments(classroomId),
      ]);

      if (enrollments.length === 0) return [];

      const studentItems: ClassroomStudentProgressItem[] = [];

      for (const enroll of enrollments) {
        const studentUid = enroll.studentUserId;

        const [purchasedSet, userCerts, userSubmissions, userProgressMap] = await Promise.all([
          learningService.getPurchasedProjectIdentifiers(studentUid),
          certificateService.getUserCertificates(studentUid),
          learningService.getUserSubmissions(studentUid),
          learningService.getAllUserProgress(studentUid),
        ]);

        const assignmentProgressList: StudentAssignmentProgress[] = [];
        let completedAssignments = 0;
        let totalProgressPoints = 0;

        for (const assign of assignments) {
          const hasLearnAccess =
            purchasedSet.has(assign.projectId) || purchasedSet.has(assign.projectSlug);

          const prog = userProgressMap[assign.projectId] || null;
          let percent = 0;
          let isLearningDone = false;

          if (prog) {
            const completedCount = prog.completedModules?.length || 0;
            const totalMod = prog.totalSteps || 7;
            percent = totalMod > 0 ? Math.min(100, Math.round((completedCount / totalMod) * 100)) : 0;
            isLearningDone = Boolean(prog.isCompleted) || percent >= 100;
          }

          const sub = userSubmissions.find((s) => s.projectId === assign.projectId) || null;
          const cert = userCerts.find((c) => c.projectId === assign.projectId) || null;

          if (isLearningDone || (sub && (sub.status === 'approved' || sub.status === 'reviewed'))) {
            completedAssignments++;
          }

          totalProgressPoints += percent;

          assignmentProgressList.push({
            assignmentId: assign.id,
            projectId: assign.projectId,
            projectTitle: assign.projectTitle,
            projectSlug: assign.projectSlug,
            dueDate: assign.dueDate,
            instructions: assign.instructions,
            assignmentStatus: assign.status,
            learnAccess: hasLearnAccess,
            learningProgressPercent: percent,
            learningCompleted: isLearningDone,
            submissionStatus: sub?.status,
            submissionId: sub?.id,
            submissionDate: sub?.createdAt,
            certificateIssued: Boolean(cert),
            certificateId: cert?.certificateId,
            lastActivityAt: prog?.lastAccessedAt || sub?.updatedAt || enroll.joinedAt,
            teacherFeedback: sub?.feedback,
          });
        }

        const overallPercent =
          assignments.length > 0
            ? Math.round(totalProgressPoints / assignments.length)
            : 0;

        studentItems.push({
          studentUserId: enroll.studentUserId,
          studentName: enroll.studentName,
          avatarColor: enroll.studentAvatarColor,
          joinedAt: enroll.joinedAt,
          assignments: assignmentProgressList,
          overallCompletionPercent: overallPercent,
          completedAssignmentsCount: completedAssignments,
          totalAssignmentsCount: assignments.length,
          certificatesCount: userCerts.length,
        });
      }

      return studentItems.sort((a, b) => a.studentName.localeCompare(b.studentName));
    } catch (error) {
      console.error('Error compiling classroom roster progress:', error);
      return [];
    }
  },

  async getClassroomAnalytics(classroomId: string): Promise<ClassroomAnalytics> {
    try {
      const [roster, assignments] = await Promise.all([
        this.getClassroomRosterWithProgress(classroomId),
        this.getClassroomAssignments(classroomId),
      ]);

      let studentsWithLearnAccess = 0;
      let studentsStarted = 0;
      let studentsCompletedCurriculum = 0;
      let submissionsCount = 0;
      let awaitingReviewCount = 0;
      let approvedCount = 0;
      let needsRevisionCount = 0;
      let certificatesIssuedCount = 0;

      for (const student of roster) {
        let studentHasAccess = false;
        let studentHasStarted = false;
        let studentHasCompletedCurr = false;

        for (const a of student.assignments) {
          if (a.learnAccess) studentHasAccess = true;
          if (a.learningProgressPercent > 0) studentHasStarted = true;
          if (a.learningCompleted) studentHasCompletedCurr = true;
          if (a.submissionStatus) submissionsCount++;
          if (a.submissionStatus === 'pending') awaitingReviewCount++;
          if (a.submissionStatus === 'approved') approvedCount++;
          if (a.submissionStatus === 'changes_requested') needsRevisionCount++;
          if (a.certificateIssued) certificatesIssuedCount++;
        }

        if (studentHasAccess) studentsWithLearnAccess++;
        if (studentHasStarted) studentsStarted++;
        if (studentHasCompletedCurr) studentsCompletedCurriculum++;
      }

      return {
        totalStudents: roster.length,
        totalAssignments: assignments.length,
        studentsWithLearnAccess,
        studentsStarted,
        studentsCompletedCurriculum,
        submissionsCount,
        awaitingReviewCount,
        approvedCount,
        needsRevisionCount,
        certificatesIssuedCount,
      };
    } catch (error) {
      console.error('Error generating classroom analytics:', error);
      return {
        totalStudents: 0,
        totalAssignments: 0,
        studentsWithLearnAccess: 0,
        studentsStarted: 0,
        studentsCompletedCurriculum: 0,
        submissionsCount: 0,
        awaitingReviewCount: 0,
        approvedCount: 0,
        needsRevisionCount: 0,
        certificatesIssuedCount: 0,
      };
    }
  },

  // =========================================================================
  // SUBMISSION REVIEW & TEACHER FEEDBACK
  // =========================================================================

  async addTeacherFeedback(params: {
    classroomId: string;
    assignmentId: string;
    projectId: string;
    studentUserId: string;
    submissionId: string;
    educatorId: string;
    educatorName: string;
    feedbackText: string;
    reviewAction: 'approved' | 'changes_requested';
  }): Promise<ClassroomFeedback> {
    const nowIso = new Date().toISOString();
    const created = await storeCreate<any>(FEEDBACK_COLLECTION, {
      classroomId: params.classroomId,
      assignmentId: params.assignmentId,
      projectId: params.projectId,
      studentUserId: params.studentUserId,
      submissionId: params.submissionId,
      educatorId: params.educatorId,
      educatorName: params.educatorName,
      feedbackText: params.feedbackText.trim(),
      reviewAction: params.reviewAction,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const submissionStatus: SubmissionStatus =
      params.reviewAction === 'approved' ? 'approved' : 'changes_requested';

    await learningService.updateSubmissionStatus(
      params.submissionId,
      submissionStatus,
      params.feedbackText.trim(),
      {
        reviewedAt: nowIso,
        approvedAt: params.reviewAction === 'approved' ? nowIso : undefined,
        approvedBy: params.educatorName,
      }
    );

    return mapFeedback(created);
  },

  async getFeedbackForStudentAssignment(
    classroomId: string,
    assignmentId: string,
    studentUserId: string
  ): Promise<ClassroomFeedback[]> {
    try {
      const items = await storeList<any>(FEEDBACK_COLLECTION, { authRequired: true });
      return items
        .map(mapFeedback)
        .filter(
          (f) =>
            f.classroomId === classroomId &&
            f.assignmentId === assignmentId &&
            f.studentUserId === studentUserId
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error getting feedback for student assignment:', error);
      return [];
    }
  },

  // =========================================================================
  // ADMIN INTEGRATION
  // =========================================================================

  async getAllClassroomsAdmin(): Promise<Classroom[]> {
    try {
      const items = await storeList<any>(CLASSROOMS_COLLECTION, { authRequired: true });
      return items
        .map(mapClassroom)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching admin classrooms:', error);
      return [];
    }
  },
};
