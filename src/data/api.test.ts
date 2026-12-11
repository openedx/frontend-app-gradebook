import lms from '@src/data/services/lms';
import {
  allowedCourseRoles, allowedOrgRoles, getAssignmentTypes, getCanUserViewGradebook,
} from './api';

jest.mock('@src/data/services/lms', () => ({
  api: {
    fetch: {
      roles: jest.fn(),
      assignmentTypes: jest.fn(),
    },
  },
}));

const rolesMock = jest.mocked(lms.api.fetch.roles);
const assignmentTypesMock = jest.mocked(lms.api.fetch.assignmentTypes);

describe('gradebook data api', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('exposes the allow-listed course roles', () => {
    expect(allowedCourseRoles).toEqual(['staff', 'instructor', 'limited_staff']);
  });

  it('exposes the allow-listed organization-wide roles', () => {
    expect(allowedOrgRoles).toEqual(['staff', 'instructor']);
  });

  describe('getCanUserViewGradebook', () => {
    const courseId = 'course-v1:OpenedX+DemoX+DemoCourse';
    const ccxCourseId = 'ccx-v1:OpenedX+DemoX+DemoCourse+ccx@1';

    it.each([courseId, ccxCourseId])('returns true for global staff in %s', async (targetCourseId) => {
      rolesMock.mockResolvedValue({ data: { is_staff: true, roles: [] } });
      await expect(getCanUserViewGradebook(targetCourseId)).resolves.toBe(true);
    });

    it.each([courseId, ccxCourseId])(
      'returns true when the user holds an allowed role in %s',
      async (targetCourseId) => {
        rolesMock.mockResolvedValue({
          data: {
            is_staff: false,
            roles: [{ org: 'OpenedX', course_id: targetCourseId, role: 'staff' }],
          },
        });
        await expect(getCanUserViewGradebook(targetCourseId)).resolves.toBe(true);
      },
    );

    it.each(['instructor', 'staff', 'limited_staff'])(
      'returns true for a %s role scoped to the course',
      async (role) => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: courseId, role }] },
        });
        await expect(getCanUserViewGradebook(courseId)).resolves.toBe(true);
      },
    );

    it('returns false for a support role scoped to the course', async () => {
      rolesMock.mockResolvedValue({
        data: { roles: [{ org: 'OpenedX', course_id: courseId, role: 'support' }] },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it('returns false for a staff role scoped to the course but listed under another organization', async () => {
      rolesMock.mockResolvedValue({
        data: { roles: [{ org: 'AnotherOrg', course_id: courseId, role: 'staff' }] },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it.each(['limited_staff', 'support'])(
      'returns false for an organization-level %s role in the course organization',
      async (role) => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: 'None', role }] },
        });
        await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
      },
    );

    it.each(['instructor', 'staff'])(
      'returns true for an organization-level %s role in the course organization',
      async (role) => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: 'None', role }] },
        });
        await expect(getCanUserViewGradebook(courseId)).resolves.toBe(true);
      },
    );

    it('requests the roles without a course filter', async () => {
      rolesMock.mockResolvedValue({ data: { roles: [] } });
      await getCanUserViewGradebook(courseId);
      expect(rolesMock).toHaveBeenCalledWith();
    });

    describe('for a CCX course', () => {
      const masterCourseId = 'course-v1:OpenedX+DemoX+DemoCourse';

      it.each([
        ['staff', ccxCourseId],
        ['limited_staff', ccxCourseId],
        ['instructor', ccxCourseId],
        ['staff', masterCourseId],
        ['limited_staff', masterCourseId],
        ['instructor', masterCourseId],
        ['ccx_coach', masterCourseId],
        ['staff', 'None'],
        ['limited_staff', 'None'],
        ['instructor', 'None'],
      ])('returns true for a %s role scoped to %s', async (role, scope) => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: scope, role }] },
        });
        await expect(getCanUserViewGradebook(ccxCourseId)).resolves.toBe(true);
      });

      it.each([
        ['support', ccxCourseId],
        ['ccx_coach', ccxCourseId],
        ['support', masterCourseId],
        ['support', 'None'],
        ['ccx_coach', 'None'],
      ])('returns false for a %s role scoped to %s', async (role, scope) => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: scope, role }] },
        });
        await expect(getCanUserViewGradebook(ccxCourseId)).resolves.toBe(false);
      });

      it('returns false for an organization-level staff role in another organization', async () => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'AnotherOrg', course_id: 'None', role: 'staff' }] },
        });
        await expect(getCanUserViewGradebook(ccxCourseId)).resolves.toBe(false);
      });

      it.each([ccxCourseId, masterCourseId])(
        'returns false for a staff role scoped to %s but listed under another organization',
        async (scope) => {
          rolesMock.mockResolvedValue({
            data: { roles: [{ org: 'AnotherOrg', course_id: scope, role: 'staff' }] },
          });
          await expect(getCanUserViewGradebook(ccxCourseId)).resolves.toBe(false);
        },
      );

      it('returns false for a staff role on another master course', async () => {
        rolesMock.mockResolvedValue({
          data: { roles: [{ org: 'OpenedX', course_id: 'course-v1:OpenedX+Another+Course', role: 'staff' }] },
        });
        await expect(getCanUserViewGradebook(ccxCourseId)).resolves.toBe(false);
      });
    });

    it('returns true for a platform-wide role represented by one entry per organization', async () => {
      rolesMock.mockResolvedValue({
        data: {
          roles: [
            { org: 'AnotherOrg', course_id: 'None', role: 'staff' },
            { org: 'OpenedX', course_id: 'None', role: 'staff' },
          ],
        },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(true);
    });

    it.each([
      ['AnotherOrg', 'None'],
      ['OpenedX', null],
    ])('returns false for a role with nonmatching scope (%s, %s)', async (org, scope) => {
      rolesMock.mockResolvedValue({
        data: { roles: [{ org, course_id: scope, role: 'staff' }] },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it('returns false when the allowed role is for a different course', async () => {
      rolesMock.mockResolvedValue({
        data: {
          is_staff: false,
          roles: [{ org: 'OpenedX', course_id: 'course-v1:OpenedX+Another+Course', role: 'staff' }],
        },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it.each([courseId, 'None'])('returns false for a student role scoped to %s', async (scope) => {
      rolesMock.mockResolvedValue({
        data: {
          is_staff: false,
          roles: [{ org: 'OpenedX', course_id: scope, role: 'student' }],
        },
      });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it('handles missing roles array without throwing', async () => {
      rolesMock.mockResolvedValue({ data: {} });
      await expect(getCanUserViewGradebook(courseId)).resolves.toBe(false);
    });

    it('rejects when the enrollment roles request fails', async () => {
      const error = new Error('Roles request failed');
      rolesMock.mockRejectedValue(error);
      await expect(getCanUserViewGradebook(courseId)).rejects.toBe(error);
    });
  });

  describe('getAssignmentTypes', () => {
    it('derives the assignment-type keys plus the flags', async () => {
      assignmentTypesMock.mockResolvedValue({
        data: {
          assignment_types: { Homework: {}, Exam: {} },
          grades_frozen: true,
          can_see_bulk_management: true,
        },
      });
      await expect(getAssignmentTypes('course-v1:X')).resolves.toEqual({
        assignmentTypes: ['Homework', 'Exam'],
        areGradesFrozen: true,
        bulkManagementAvailable: true,
      });
    });

    it('returns safe defaults for an empty payload', async () => {
      assignmentTypesMock.mockResolvedValue({ data: {} });
      await expect(getAssignmentTypes('course-v1:X')).resolves.toEqual({
        assignmentTypes: [],
        areGradesFrozen: false,
        bulkManagementAvailable: false,
      });
    });
  });
});
