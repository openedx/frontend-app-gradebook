import lms from '@src/data/services/lms';

/** LMS course roles that grant permission to view the gradebook. */
export const allowedRoles = ['staff', 'limited_staff', 'instructor', 'support'];

interface CourseRole {
  course_id: string;
  org?: string;
  role: string;
}

/** Derived assignment-type data consumed by filters and the header. */
export interface AssignmentTypesData {
  assignmentTypes: string[];
  areGradesFrozen: boolean;
  bulkManagementAvailable: boolean;
}

/**
 * getCanUserViewGradebook(courseId)
 * Fetches the current user's roles and derives whether they may view the
 * gradebook (global staff, or holding an allowed course or organization role).
 */
export const getCanUserViewGradebook = async (courseId: string): Promise<boolean> => {
  const { data } = await lms.api.fetch.roles(courseId);
  const courseOrg = /^course-v1:([^+]+)\+[^+]+\+[^+]+/.exec(courseId)?.[1];
  const isAllowedRole = (role: CourseRole) => (
    allowedRoles.includes(role.role) && (
      role.course_id === courseId
      || (role.course_id === 'None' && courseOrg !== undefined && role.org === courseOrg)
    )
  );
  return Boolean(data.is_staff || (data.roles || []).some(isAllowedRole));
};

/**
 * getAssignmentTypes(courseId)
 * Fetches grading info and derives the assignment-type list plus the
 * grades-frozen and bulk-management flags that ride along with it.
 */
export const getAssignmentTypes = async (courseId: string): Promise<AssignmentTypesData> => {
  const { data } = await lms.api.fetch.assignmentTypes(courseId);
  return {
    assignmentTypes: Object.keys(data.assignment_types || {}),
    areGradesFrozen: Boolean(data.grades_frozen),
    bulkManagementAvailable: Boolean(data.can_see_bulk_management),
  };
};
