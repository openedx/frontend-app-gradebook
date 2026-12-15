import lms from '@src/data/services/lms';

/**
 * Organization-wide or platform-wide roles that grant permission to view the
 * gradebook of a regular course. The LMS author-access check admits only org
 * staff and instructors; platform-wide assignments arrive as one entry per
 * organization.
 */
export const allowedOrgRoles = ['staff', 'instructor'];

/**
 * Roles that grant permission when assigned on the course itself, and on every
 * scope of a CCX course (the CCX, its master course or the organization; see
 * `_has_ccx_gradebook_access`). `limited_staff` inherits from `staff` in those
 * LMS checks.
 */
export const allowedCourseRoles = [...allowedOrgRoles, 'limited_staff'];
const ccxMasterCourseRoles = [...allowedCourseRoles, 'ccx_coach'];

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

interface ParsedCourseKey {
  org: string;
  isCcx: boolean;
  masterCourseId: string;
}

/** Parses a `course-v1:` or `ccx-v1:` key; returns undefined for any other key. */
const parseCourseKey = (courseId: string): ParsedCourseKey | undefined => {
  const [orgKey, course, run] = courseId.split('+');
  const [namespace, org, extra] = orgKey.split(':');
  if (!['course-v1', 'ccx-v1'].includes(namespace) || !org || !course || !run || extra !== undefined) {
    return undefined;
  }
  return { org, isCcx: namespace === 'ccx-v1', masterCourseId: `course-v1:${org}+${course}+${run}` };
};

// The LMS matches a course role on both its course and its organization.
const hasCourseRole = (role: CourseRole, courseId: string, org: string, roles: string[]) => (
  role.course_id === courseId && role.org === org && roles.includes(role.role)
);

const hasOrgRole = (role: CourseRole, org: string, roles: string[]) => (
  role.course_id === 'None' && role.org === org && roles.includes(role.role)
);

/**
 * getCanUserViewGradebook(courseId)
 * Fetches the current user's roles and derives whether they may view the
 * gradebook (global staff, or holding an allowed course or organization role).
 */
export const getCanUserViewGradebook = async (courseId: string): Promise<boolean> => {
  const { data } = await lms.api.fetch.roles();
  const courseKey = parseCourseKey(courseId);
  const isAllowedRole = (role: CourseRole) => {
    if (courseKey === undefined) {
      return false;
    }
    if (courseKey.isCcx) {
      // The LMS also admits a master-course coach without a separate CCX staff role.
      return hasCourseRole(role, courseId, courseKey.org, allowedCourseRoles)
        || hasCourseRole(role, courseKey.masterCourseId, courseKey.org, ccxMasterCourseRoles)
        || hasOrgRole(role, courseKey.org, allowedCourseRoles);
    }
    return hasCourseRole(role, courseId, courseKey.org, allowedCourseRoles)
      || hasOrgRole(role, courseKey.org, allowedOrgRoles);
  };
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
