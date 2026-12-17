import { phaseProblem, standardPhases } from './methodology.js';

describe('standardPhases', () => {
  it('covers the project dates without gaps or overlaps', () => {
    const phases = standardPhases('p', '2026-01-01', '2026-03-31');
    expect(phases).toHaveLength(5);
    expect(phases[0].startDate).toBe('2026-01-01');
    expect(phases[4].dueDate).toBe('2026-03-31');
    for (let i = 1; i < 5; i++) {
      const gap =
        Date.parse(phases[i].startDate) - Date.parse(phases[i - 1].dueDate);
      expect(gap).toBe(24 * 60 * 60 * 1000);
    }
  });
});

describe('phaseProblem', () => {
  const done = { id: 'a', name: 'Design', order: 1, approvedAt: new Date() };
  const open = { id: 'b', name: 'Build', order: 2, approvedAt: null };
  const later = { id: 'c', name: 'Test', order: 3, approvedAt: null };
  const all = [done, open, later];

  it('lets work start in the open phase', () => {
    const before = { status: 'todo', phaseId: 'b' } as const;
    expect(phaseProblem(before, { ...before, status: 'done' }, all)).toBeNull();
  });

  it('keeps later phases closed, but lets them be planned', () => {
    const before = { status: 'backlog', phaseId: 'c' } as const;
    expect(phaseProblem(before, { ...before, status: 'todo' }, all)).toBeNull();
    expect(
      phaseProblem(before, { ...before, status: 'in_progress' }, all),
    ).toMatch(/can't start until “Build”/);
  });

  it('protects an approved phase', () => {
    expect(phaseProblem(null, { status: 'todo', phaseId: 'a' }, all)).toMatch(
      /already approved/,
    );
  });
});
