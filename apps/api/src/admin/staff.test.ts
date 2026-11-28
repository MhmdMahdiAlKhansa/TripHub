import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from '../testing/harness';

let h: Harness;
beforeAll(async () => { h = await createHarness(); });
afterAll(async () => { await h.close(); });
const S = '/api/v1/admin/staff';

describe('staff management', () => {
  it('an administrator grants and removes staff roles; the change ends the person\'s sessions and is audited', async () => {
    const admin = await h.staff('ADMIN');
    const person = await h.newUser();
    await h.http().post(`${S}/role`).set('Cookie', admin.cookie).send({ email: person.email, role: 'VERIFIER' }).expect(200);
    expect((await h.db.user.findUniqueOrThrow({ where: { id: person.id } })).platformRole).toBe('VERIFIER');
    await h.http().get('/api/v1/auth/me').set('Cookie', person.cookie).expect(401); // signed out by the change
    const list = await h.http().get(S).set('Cookie', admin.cookie).expect(200);
    expect(list.body.staff).toEqual(expect.arrayContaining([expect.objectContaining({ email: person.email, role: 'VERIFIER', twoStepEnabled: false })]));
    await h.http().post(`${S}/role`).set('Cookie', admin.cookie).send({ email: person.email, role: 'NONE' }).expect(200);
    expect((await h.db.user.findUniqueOrThrow({ where: { id: person.id } })).platformRole).toBe('NONE');
    expect(await h.db.auditEvent.count({ where: { action: 'staff.role_changed', entityId: person.id } })).toBe(2);
  });

  it('only administrators can manage staff, an administrator cannot demote themselves, and unknown people are refused', async () => {
    const admin = await h.staff('ADMIN');
    const finance = await h.staff('FINANCE');
    await h.http().get(S).set('Cookie', finance.cookie).expect(403);
    const customer = await h.newUser();
    await h.http().get(S).set('Cookie', customer.cookie).expect(404);
    expect((await h.http().post(`${S}/role`).set('Cookie', admin.cookie).send({ email: admin.email, role: 'SUPPORT' }).expect(409)).body.code).toBe('cannot_demote_self');
    await h.http().post(`${S}/role`).set('Cookie', admin.cookie).send({ email: `nobody-${Date.now()}@example.test`, role: 'SUPPORT' }).expect(404);
  });
});
