/**
 * Security test specification for LifeFlow AI Firestore rules.
 * Documents the 12 adversarial "Dirty Dozen" checks expected to fail with PERMISSION_DENIED.
 */

export const DIRTY_DOZEN_SECURITY_CASES = [
  {
    id: 1,
    name: 'Cross-user task get',
    operation: 'GET /users/userA/tasks/task1 as userB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Owner spoofing on create',
    operation: 'CREATE /users/userA/tasks/t1 with ownerId="userB" as userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write',
    operation: 'CREATE /users/userA/tasks/t1 with email_verified=false',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field injection on update',
    operation: 'UPDATE /users/userA/tasks/t1 adding { isAdmin: true }',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Immutable ownerId mutation',
    operation: 'UPDATE /users/userA/tasks/t1 changing ownerId',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Forged createdAt client timestamp',
    operation: 'CREATE /users/userA/tasks/t1 with createdAt="2020-01-01T00:00:00Z"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Invalid priority enum',
    operation: 'CREATE /users/userA/tasks/t1 with priority="critical"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized title poisoning',
    operation: 'CREATE /users/userA/tasks/t1 with title length 500 (max 120)',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path ID poisoning',
    operation: 'CREATE /users/userA/tasks/bad$id!space',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid deadline format',
    operation: 'CREATE /users/userA/tasks/t1 with deadline="tomorrow"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded schedule blocks array',
    operation: 'CREATE /users/userA/schedules/2026-12-28 with 35 blocks (max 30)',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user list query',
    operation: 'LIST /users/userA/tasks as userB',
    expected: 'PERMISSION_DENIED',
  },
] as const;
