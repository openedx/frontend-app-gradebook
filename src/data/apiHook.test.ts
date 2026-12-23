import { createElement, ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';

import { createQueryClientWrapper } from '@src/testUtils';
import { CourseIdContext } from './courseIdContext';
import { getAssignmentTypes, getCanUserViewGradebook } from './api';
import {
  useAssignmentTypes,
  useCanUserViewGradebook,
  useCanViewGradebook,
  useCourseIdWithGate,
  useShowBulkManagement,
} from './apiHook';

jest.mock('./api', () => ({
  getCanUserViewGradebook: jest.fn(),
  getAssignmentTypes: jest.fn(),
}));

const canViewMock = jest.mocked(getCanUserViewGradebook);
const assignmentTypesMock = jest.mocked(getAssignmentTypes);

let currentCourseId = '';
const setCourse = (courseId: string | undefined) => {
  currentCourseId = courseId ?? '';
};

const renderQueryHook = <T,>(hook: () => T) => {
  const QueryClientWrapper = createQueryClientWrapper();
  const wrapper = ({ children }: { children: ReactNode }) => createElement(
    QueryClientWrapper,
    null,
    createElement(CourseIdContext.Provider, { value: currentCourseId }, children),
  );
  return renderHook(hook, { wrapper });
};

describe('root apiHook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setCourse('course-v1:X');
    canViewMock.mockResolvedValue(true);
    assignmentTypesMock.mockResolvedValue({
      assignmentTypes: ['Homework'],
      areGradesFrozen: false,
      bulkManagementAvailable: true,
    });
  });

  describe('useCanUserViewGradebook', () => {
    it('stays disabled when courseId is missing', () => {
      setCourse('');
      const { result } = renderQueryHook(() => useCanUserViewGradebook());
      expect(result.current.fetchStatus).toBe('idle');
      expect(canViewMock).not.toHaveBeenCalled();
    });

    it('resolves with the roles result for the current courseId', async () => {
      const { result } = renderQueryHook(() => useCanUserViewGradebook());
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toBe(true);
      expect(canViewMock).toHaveBeenCalledWith('course-v1:X');
    });
  });

  describe('useCanViewGradebook', () => {
    it('is optimistic (`true`) while the roles query is loading', () => {
      canViewMock.mockImplementation(() => new Promise(() => {}));
      const { result } = renderQueryHook(useCanViewGradebook);
      expect(result.current).toBe(true);
    });

    it('reflects the resolved value once loaded', async () => {
      canViewMock.mockResolvedValue(false);
      const { result } = renderQueryHook(useCanViewGradebook);
      await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns false when the LMS denies the gradebook permission', async () => {
      assignmentTypesMock.mockRejectedValue({
        response: { status: 403, data: { error_code: 'user_permissions' } },
      });
      const { result } = renderQueryHook(useCanViewGradebook);
      await waitFor(() => expect(assignmentTypesMock).toHaveBeenCalledWith('course-v1:X'));
      await waitFor(() => expect(result.current).toBe(false));
    });

    it('stays true when the LMS rejects the request for a disabled feature', async () => {
      assignmentTypesMock.mockRejectedValue({
        response: { status: 403, data: { error_code: 'feature_not_enabled' } },
      });
      const { result } = renderQueryHook(() => ({
        canView: useCanViewGradebook(),
        assignmentTypes: useAssignmentTypes('course-v1:X'),
      }));
      await waitFor(() => expect(result.current.assignmentTypes.isError).toBe(true));
      expect(result.current.canView).toBe(true);
    });

    it('returns false when the roles query errors out', async () => {
      // 4xx-shaped so the shared retry rule (`query.ts`) doesn't retry it.
      canViewMock.mockRejectedValue({ response: { status: 403 } });
      const { result } = renderQueryHook(useCanViewGradebook);
      await waitFor(() => expect(result.current).toBe(false));
    });
  });

  describe('useCourseIdWithGate', () => {
    it('starts gated and opens once the roles query resolves truthy', async () => {
      const { result } = renderQueryHook(useCourseIdWithGate);
      expect(result.current).toEqual({ courseId: 'course-v1:X', enabled: false });
      await waitFor(() => expect(result.current.enabled).toBe(true));
    });
  });

  describe('useAssignmentTypes', () => {
    it('stays disabled without a courseId', () => {
      const { result } = renderQueryHook(() => useAssignmentTypes(''));
      expect(result.current.fetchStatus).toBe('idle');
    });

    it('stays disabled when the caller passes enabled=false', () => {
      const { result } = renderQueryHook(
        () => useAssignmentTypes('course-v1:X', { enabled: false }),
      );
      expect(result.current.fetchStatus).toBe('idle');
    });

    it('fetches and returns the derived assignment-types data', async () => {
      const { result } = renderQueryHook(() => useAssignmentTypes('course-v1:X'));
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data?.assignmentTypes).toEqual(['Homework']);
    });
  });

  describe('useShowBulkManagement', () => {
    it('is false while gated (roles query not yet resolved)', () => {
      canViewMock.mockImplementation(() => new Promise(() => {}));
      const { result } = renderQueryHook(useShowBulkManagement);
      expect(result.current).toBe(false);
    });

    it('reflects the bulk-management flag from the assignment-types payload', async () => {
      const { result } = renderQueryHook(useShowBulkManagement);
      await waitFor(() => expect(result.current).toBe(true));
    });
  });
});
