import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { DEMO_PASSWORD, seedDemo } from './../src/demo/seed-demo.js';
import { MailService } from './../src/mail/mail.service.js';
import { RemindersService } from './../src/reminders/reminders.service.js';

type Json = Record<string, any>;
type Method = 'get' | 'post' | 'patch' | 'delete';

describe('API (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    db = app.get(DataSource);
    if (!String(db.options.database).endsWith('_test')) {
      throw new Error('Refusing to empty a database that is not for tests');
    }
  });

  // Every test starts from the demo workspace
  beforeEach(async () => {
    await db.synchronize(true);
    await seedDemo(db);
    mails().length = 0;
  });

  const mails = () => app.get(MailService).sent;
  const mailTo = (email: string) => mails().filter((m) => m.to.email === email);

  afterAll(() => app.close());

  async function signIn(email: string, orgId?: string) {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: DEMO_PASSWORD });
    if (login.status !== 200) throw new Error(JSON.stringify(login.body));
    const token = (login.body as Json).accessToken as string;
    const call =
      (method: Method) =>
      async (path: string, status: number, body?: object): Promise<any> => {
        const req = request(app.getHttpServer())
          [method](`/api${path}`)
          .set('Authorization', `Bearer ${token}`);
        if (orgId) void req.set('X-Org-Id', orgId);
        const res = await req.send(body);
        if (res.status !== status) {
          throw new Error(
            `${method} ${path}: expected ${status}, got ${res.status} ${JSON.stringify(res.body)}`,
          );
        }
        return res.body;
      };
    return {
      token,
      get: call('get'),
      post: call('post'),
      patch: call('patch'),
      delete: call('delete'),
    };
  }

  const server = () => app.getHttpServer();
  const superAdmin = (orgId?: string) => signIn('super@pmk.dev', orgId);
  const admin = () => signIn('amina@pmk.dev');
  const manager = () => signIn('luka@pmk.dev');
  const staff = () => signIn('sara@pmk.dev');
  const otherAdmin = () => signIn('petra@alpine.dev');

  const person = (n: number) => ({
    name: `P${n}`,
    email: `p${n}@alpine.dev`,
  });

  const named = (list: Json[], name: string): Json => {
    const found = list.find((x) => x.name === name || x.title === name);
    if (!found) throw new Error(`No “${name}”`);
    return found;
  };

  describe('task collaboration', () => {
    const sign = (name: string) => signIn(`${name}@pmk.dev`);
    /** Ids of the demo people by first name */
    const people = async () => {
      const list: Json[] = await (await admin()).get('/users', 200);
      const id = (first: string) =>
        list.find((u) => (u.name as string).startsWith(first))!.id as string;
      return {
        amina: id('Amina'),
        luka: id('Luka'),
        sara: id('Sara'),
        nina: id('Nina'),
        jon: id('Jon'),
        david: id('David'),
      };
    };
    /** Sara's open tasks on Website Redesign */
    const saraTasks = async () => {
      const sara = await staff();
      const web = named(await sara.get('/projects', 200), 'Website Redesign');
      const tasks: Json[] = await sara.get(
        `/tasks?projectId=${web.id}&assigneeId=${(await people()).sara}`,
        200,
      );
      const open = tasks.filter((t) =>
        ['todo', 'in_progress'].includes(t.status as string),
      );
      expect(open.length).toBeGreaterThan(1);
      return open;
    };

    it('has staff finish their tasks through a reviewer', async () => {
      const ids = await people();
      const [task, other] = await saraTasks();
      const sara = await staff();
      const nina = await sign('nina');
      const path = `/tasks/${task!.id}`;

      await sara.patch(path, 403, { status: 'done' });
      await sara.post(`${path}/move`, 403, { status: 'done' });
      await sara.patch(path, 400, { status: 'review' });
      await sara.post(`${path}/review`, 400, { reviewerId: ids.sara });
      await sara.post(`${path}/review`, 400, { reviewerId: ids.david });

      const sent = await sara.post(`${path}/review`, 200, {
        reviewerId: ids.nina,
        note: 'Ready, see the new header',
      });
      expect(sent).toMatchObject({ status: 'review', reviewerId: ids.nina });
      expect(sent.reviewRequestedAt).toBeTruthy();
      expect(sent.comments.at(-1).body).toBe('Ready, see the new header');
      const [request_] = mailTo('nina@pmk.dev');
      expect(request_!.subject).toContain('Review requested');
      expect(request_!.text).toContain(
        `https://app.test/tasks?task=${task!.id}`,
      );

      // Only the reviewer, or a manager, decides
      await sara.post(`${path}/review/approve`, 403, {});
      await (await sign('jon')).post(`${path}/review/approve`, 403, {});
      await nina.post(`${path}/review/changes`, 400, {});
      const back = await nina.post(`${path}/review/changes`, 200, {
        note: 'The logo is blurry',
      });
      expect(back).toMatchObject({
        status: 'in_progress',
        reviewRequestedAt: null,
      });
      expect(back.comments.at(-1)).toMatchObject({
        kind: 'changes_requested',
        body: 'The logo is blurry',
      });
      expect(mailTo('sara@pmk.dev')[0]!.subject).toContain('Changes requested');
      await nina.post(`${path}/review/approve`, 409, {});

      // Sent again with the same reviewer, then approved
      await sara.post(`${path}/move`, 200, { status: 'review' });
      const done = await nina.post(`${path}/review/approve`, 200, {
        note: 'Looks great',
      });
      expect(done.status).toBe('done');
      expect(done.completedAt).toBeTruthy();
      expect(done.comments.at(-1)).toMatchObject({ kind: 'approved' });
      expect(mailTo('sara@pmk.dev')[1]!.subject).toContain('Approved');

      // Admins can review too, and managers finish tasks directly
      await sara.post(`/tasks/${other!.id}/review`, 200, {
        reviewerId: ids.amina,
      });
      await (
        await manager()
      ).patch(`/tasks/${other!.id}`, 200, {
        status: 'done',
      });
    });

    it('lists reviews in the daily email', async () => {
      const ids = await people();
      const [task] = await saraTasks();
      await (
        await staff()
      ).post(`/tasks/${task!.id}/review`, 200, {
        reviewerId: ids.jon,
      });
      mails().length = 0;
      await app.get(RemindersService).sendDaily();
      expect(mailTo('jon@pmk.dev')[0]!.text).toContain(
        'Waiting for your review',
      );
    });

    it('gives subtasks their own assignee', async () => {
      const ids = await people();
      const [task] = await saraTasks();
      const luka = await manager();
      const path = `/tasks/${task!.id}/subtasks`;
      await luka.post(path, 400, { title: 'Icons', assigneeId: ids.david });
      const { subtasks } = await luka.post(path, 201, {
        title: 'Icons',
        assigneeId: ids.jon,
        dueDate: '2027-01-15',
      });
      const part = subtasks.at(-1);
      expect(part).toMatchObject({
        assigneeId: ids.jon,
        dueDate: '2027-01-15',
      });

      const jon = await sign('jon');
      const ticked = await jon.patch(`${path}/${part.id}`, 200, { done: true });
      expect(ticked.subtasks.at(-1).done).toBe(true);
      await jon.patch(`${path}/${part.id}`, 403, { title: 'Mine now' });
      await (
        await sign('nina')
      ).patch(`${path}/${part.id}`, 403, { done: false });
      // The task's assignee splits up the work too
      await (
        await staff()
      ).post(path, 201, { title: 'Copy', assigneeId: ids.nina });
    });

    it('threads comments that their authors can edit', async () => {
      const [task] = await saraTasks();
      const path = `/tasks/${task!.id}/comments`;
      const jon = await sign('jon');
      const sara = await staff();
      const withJon = await jon.post(path, 201, { body: 'Can I help?' });
      const root = withJon.comments.at(-1);
      const reply = (
        await sara.post(path, 201, {
          body: 'Yes, take the icons',
          parentId: root.id,
        })
      ).comments.at(-1);
      expect(reply.parentId).toBe(root.id);
      const deeper = (
        await jon.post(path, 201, {
          body: 'On it',
          parentId: reply.id,
        })
      ).comments.at(-1);
      expect(deeper.parentId).toBe(root.id);

      const edited = await jon.patch(`${path}/${root.id}`, 200, {
        body: 'Can I help with this?',
      });
      expect(
        edited.comments.find((c: Json) => c.id === root.id).editedAt,
      ).toBeTruthy();
      await sara.patch(`${path}/${root.id}`, 403, { body: 'No' });
      await sara.delete(`${path}/${root.id}`, 403);
      await (await sign('david')).post(path, 404, { body: 'Hi' });
      await sara.post(path, 400, { body: '  ' });

      const after = await (await manager()).delete(`${path}/${root.id}`, 200);
      expect(after.comments.map((c: Json) => c.id)).not.toContain(deeper.id);
    });

    it('keeps files on tasks and comments', async () => {
      const [task] = await saraTasks();
      const sara = await staff();
      const path = `/api/tasks/${task!.id}`;
      const upload = (token: string, url = `${path}/attachments`) =>
        request(server()).post(url).set('Authorization', `Bearer ${token}`);

      const res = await upload(sara.token)
        .attach('files', Buffer.from('%PDF plan'), 'načrt.pdf')
        .attach('files', Buffer.from('a,b'), 'data.csv')
        .expect(201);
      const files = (res.body as Json).attachments as Json[];
      expect(files.map((f) => f.fileName)).toEqual(['načrt.pdf', 'data.csv']);
      expect(files[0]).toMatchObject({ size: 9, commentId: null });
      expect(files[0]).not.toHaveProperty('data');

      const download = await request(server())
        .get(`${path}/attachments/${files[0]!.id as string}`)
        .set('Authorization', `Bearer ${sara.token}`)
        .buffer(true)
        .parse((r, done) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect((download.body as Buffer).toString()).toBe('%PDF plan');
      expect(download.headers['content-disposition']).toMatch(/^attachment;/);
      expect(download.headers['x-content-type-options']).toBe('nosniff');
      const david = await sign('david');
      await david.get(
        `/tasks/${task!.id}/attachments/${files[0]!.id as string}`,
        404,
      );

      // A comment with a file, and a file alone
      const commented = await upload(sara.token, `${path}/comments`)
        .field('body', 'Screenshot attached')
        .attach('files', Buffer.from('png'), 'screen.png')
        .expect(201);
      const comment = ((commented.body as Json).comments as Json[]).at(-1)!;
      const onComment = ((commented.body as Json).attachments as Json[]).at(
        -1,
      )!;
      expect(onComment).toMatchObject({
        commentId: comment.id,
        fileName: 'screen.png',
      });
      await upload(sara.token, `${path}/comments`)
        .attach('files', Buffer.from('x'), 'only.txt')
        .expect(201);

      await upload(sara.token)
        .attach('files', Buffer.alloc(10 * 1024 * 1024 + 1), 'big.bin')
        .expect(413);
      await upload(sara.token).expect(400);

      // Uploaders and managers delete files
      const jon = await sign('jon');
      await jon.delete(
        `/tasks/${task!.id}/attachments/${files[0]!.id as string}`,
        403,
      );
      const left = await (
        await manager()
      ).delete(`/tasks/${task!.id}/attachments/${files[0]!.id as string}`, 200);
      expect(left.attachments).toHaveLength(3);

      // Counted against the plan
      const orgs: Json[] = await (
        await superAdmin()
      ).get('/organizations', 200);
      const usage = named(orgs, 'Brightline Digital').usage as Json;
      expect(usage.storage).toBe(3 + 3 + 1);
      // Starter allows 500 MB
      await db.query(
        `UPDATE organizations SET plan = 'starter' WHERE name = 'Brightline Digital'`,
      );
      await db.query(
        `UPDATE attachments SET size = 500 * 1024 * 1024 WHERE "fileName" = 'data.csv'`,
      );
      const full = await upload(sara.token)
        .attach('files', Buffer.from('x'), 'more.txt')
        .expect(413);
      expect((full.body as Json).message).toContain('500 MB');
    });
  });

  describe('email', () => {
    const login = (email: string, password: string) =>
      request(server()).post('/api/auth/login').send({ email, password });

    it('sends new members their login details', async () => {
      const { temporaryPassword, emailed, user } = await (
        await admin()
      ).post('/users', 201, person(1));
      expect(emailed).toBe(true);
      const [mail] = mailTo(person(1).email);
      expect(mail!.subject).toContain('Brightline Digital');
      expect(mail!.text).toContain(temporaryPassword);
      expect(mail!.text).toContain('Amina Koval');
      expect(mail!.html).toContain('https://app.test/login');
      await login(person(1).email, temporaryPassword).expect(200);

      // Not when the manager says so
      const quiet = await (
        await admin()
      ).post('/users', 201, { ...person(2), sendEmail: false });
      expect(quiet.emailed).toBeNull();
      expect(mailTo(person(2).email)).toHaveLength(0);
      expect(user.email).toBe(person(1).email);
    });

    it('sends the first admin of a new organization their login details', async () => {
      const created = await (
        await superAdmin()
      ).post('/organizations', 201, {
        name: 'Nova <d.o.o.>',
        plan: 'starter',
        adminName: 'Ana',
        adminEmail: 'ana@nova.si',
      });
      expect(created.emailed).toBe(true);
      const [mail] = mailTo('ana@nova.si');
      expect(mail!.text).toContain(created.temporaryPassword);
      expect(mail!.html).toContain('Nova &lt;d.o.o.&gt;');
    });

    it('lets managers send new login details or set a password', async () => {
      const amina = await admin();
      const sara = named(await amina.get('/users', 200), 'Sara Horvat');
      const old = await login('sara@pmk.dev', DEMO_PASSWORD).expect(200);
      const oldToken = (old.body as Json).accessToken as string;

      const sent = await amina.post(
        `/users/${sara.id}/reset-password`,
        200,
        {},
      );
      expect(sent.emailed).toBe(true);
      expect(mailTo('sara@pmk.dev')[0]!.text).toContain(sent.temporaryPassword);
      await login('sara@pmk.dev', DEMO_PASSWORD).expect(401);
      await request(server())
        .get('/api/users/me')
        .set('Authorization', `Bearer ${oldToken}`)
        .expect(401);

      const set = await amina.post(`/users/${sara.id}/reset-password`, 200, {
        password: 'chosen-by-amina',
        sendEmail: false,
      });
      expect(set).toEqual({ emailed: null });
      expect(mailTo('sara@pmk.dev')).toHaveLength(1);
      await login('sara@pmk.dev', 'chosen-by-amina').expect(200);
      await amina.post(`/users/${sara.id}/reset-password`, 400, {
        password: 'short',
      });
      const me = named(await amina.get('/users', 200), 'Amina Koval');
      await amina.post(`/users/${me.id}/reset-password`, 403, {});
    });

    it('lets project managers do that only for staff on their projects', async () => {
      const luka = await manager();
      const people = await (await admin()).get('/users', 200);
      const sara = named(people, 'Sara Horvat');
      const amina = named(people, 'Amina Koval');
      const set = await luka.post(`/users/${sara.id}/reset-password`, 200, {
        password: 'chosen-by-luka',
      });
      expect(set.emailed).toBe(true);
      expect(mailTo('sara@pmk.dev')[0]!.text).toContain('chosen-by-luka');
      await luka.post(`/users/${amina.id}/reset-password`, 403, {});
      // Staff who share no project with Luka
      const { user: stranger } = await (
        await admin()
      ).post('/users', 201, { ...person(3), sendEmail: false });
      await luka.post(`/users/${stranger.id}/reset-password`, 403, {});
      // Sara's own session ended with the new password; Nina is staff too
      await (
        await signIn('nina@pmk.dev')
      ).post(`/users/${stranger.id}/reset-password`, 403, {});
    });

    it('resets a forgotten password with a link that works once', async () => {
      const forgot = (email: string) =>
        request(server())
          .post('/api/auth/forgot-password')
          .send({ email })
          .expect(204);
      await forgot('nobody@pmk.dev');
      expect(mails()).toHaveLength(0);
      await forgot('Sara@PMK.dev');
      const [mail] = mailTo('sara@pmk.dev');
      const token = /token=([\w-]+)/.exec(mail!.text)![1]!;
      expect(mail!.text).toContain('https://app.test/reset-password?token=');

      const reset = (password: string, t = token) =>
        request(server())
          .post('/api/auth/reset-password')
          .send({ token: t, password });
      await reset('short').expect(400);
      await reset('a-new-password', 'not-a-token').expect(400);
      await reset('a-new-password').expect(204);
      await reset('another-password').expect(400);
      await login('sara@pmk.dev', 'a-new-password').expect(200);

      // A few requests, then quiet
      for (let i = 0; i < 5; i++) await forgot('sara@pmk.dev');
      expect(mailTo('sara@pmk.dev')).toHaveLength(3);
    });

    it('sends each person one daily reminder with their open and overdue tasks', async () => {
      const reminders = app.get(RemindersService);
      const today = reminders.now().day;
      const first = await reminders.sendDaily(today);
      expect(first.sent).toBeGreaterThan(0);
      expect(first.failed).toBe(0);
      expect(await reminders.sendDaily(today)).toMatchObject({ sent: 0 });

      // Sara has an overdue task in the demo; Luka also sees overdue work of his team
      const [sara] = mailTo('sara@pmk.dev');
      expect(sara!.subject).toMatch(/overdue/);
      expect(sara!.text).toContain('Overdue (');
      expect(sara!.text).not.toContain('in your projects');
      const [luka] = mailTo('luka@pmk.dev');
      expect(luka!.text).toContain('Overdue in your projects');
      expect(luka!.text).toContain('Sara Horvat');
      const [amina] = mailTo('amina@pmk.dev');
      expect(amina!.text).toContain('Overdue across Brightline Digital');
      expect(mailTo('super@pmk.dev')).toHaveLength(0);

      // Turned off in Settings
      mails().length = 0;
      await (
        await staff()
      ).patch('/users/me', 200, {
        preferences: { emailReminders: false },
      });
      const tomorrow = new Date(Date.now() + 86_400_000);
      await reminders.sendDaily(reminders.now(tomorrow).day);
      expect(mailTo('sara@pmk.dev')).toHaveLength(0);
      expect(mailTo('luka@pmk.dev')).toHaveLength(1);

      // Asked for now, it still comes
      const now = await (await staff()).post('/reminders/me', 200);
      expect(now).toEqual({ sent: true, empty: false });
    });

    it('runs the reminders for an outside scheduler with the secret only', async () => {
      await request(server()).post('/api/reminders/run').expect(401);
      await request(server())
        .post('/api/reminders/run')
        .set('Authorization', 'Bearer wrong')
        .expect(401);
      const res = await request(server())
        .post('/api/reminders/run')
        .set('Authorization', 'Bearer test-cron-secret')
        .expect(200);
      expect((res.body as Json).sent).toBeGreaterThan(0);
    });

    it('sends admins a test email', async () => {
      const res = await (await admin()).post('/mail/test', 200);
      expect(res.to).toBe('amina@pmk.dev');
      await (await manager()).post('/mail/test', 403);
    });
  });

  describe('sign-in', () => {
    const login = (email: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password });

    it('ignores the case of the email', async () => {
      await login(' Amina@PMK.dev ', DEMO_PASSWORD).expect(200);
    });

    it('refuses wrong passwords, bad input and suspended organizations', async () => {
      await login('amina@pmk.dev', 'wrong-password').expect(401);
      await login('not-an-email', DEMO_PASSWORD).expect(400);
      await login('olga@harbor.dev', DEMO_PASSWORD).expect(403);
    });

    it('needs a token everywhere else', async () => {
      for (const path of ['workspace', 'tasks', 'users', 'organizations']) {
        await request(app.getHttpServer()).get(`/api/${path}`).expect(401);
      }
    });

    it('applies suspension, removal and role changes to existing tokens', async () => {
      const boss = await superAdmin();
      const petra = await otherAdmin();
      const eva = await signIn('eva@alpine.dev');
      const marko = await signIn('marko@alpine.dev');
      const members = (await petra.get('/users', 200)) as Json[];

      await eva.get('/expenses', 403);
      await petra.patch(`/users/${named(members, 'Eva Lang').id}`, 200, {
        role: 'project_manager',
      });
      await eva.get('/expenses', 200);
      await petra.delete(`/users/${named(members, 'Marko Bianchi').id}`, 204);
      await marko.get('/workspace', 401);

      const orgs = (await boss.get('/organizations', 200)) as Json[];
      await boss.patch(
        `/organizations/${named(orgs, 'Alpine Build Co').id}`,
        200,
        {
          status: 'suspended',
        },
      );
      await petra.get('/workspace', 403);
    });

    it('changes and resets passwords', async () => {
      const sara = await staff();
      await sara.post('/users/me/password', 400, {
        currentPassword: 'wrong',
        newPassword: 'a-new-password',
      });
      await sara.post('/users/me/password', 204, {
        currentPassword: DEMO_PASSWORD,
        newPassword: 'a-new-password',
      });
      await login('sara@pmk.dev', 'a-new-password').expect(200);

      const amina = await admin();
      const { id } = named(await amina.get('/users', 200), 'Sara Horvat');
      const reset = await amina.post(`/users/${id}/reset-password`, 200);
      await login('sara@pmk.dev', reset.temporaryPassword).expect(200);
    });
  });

  describe('organizations', () => {
    it('are run by super admins only', async () => {
      const boss = await superAdmin();
      const orgs = (await boss.get('/organizations', 200)) as Json[];
      expect(orgs).toHaveLength(3);
      expect(named(orgs, 'Brightline Digital')).toMatchObject({
        usage: { members: 6, projects: 4 },
        limits: { seats: 25, projects: 15 },
        admins: [{ name: 'Amina Koval' }],
      });
      await (await admin()).get('/organizations', 403);
    });

    it('are created with an admin who can sign in', async () => {
      const boss = await superAdmin();
      const dto = {
        name: 'Nova Labs',
        plan: 'starter',
        adminName: 'Nina',
        adminEmail: 'Nina@nova.dev',
      };
      await boss.post('/organizations', 409, {
        ...dto,
        adminEmail: 'amina@pmk.dev',
      });
      const { temporaryPassword } = await boss.post('/organizations', 201, dto);
      expect(await boss.get('/organizations', 200)).toHaveLength(4);
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nina@nova.dev', password: temporaryPassword })
        .expect(200);
    });

    it('can be opened by a super admin with X-Org-Id', async () => {
      const boss = await superAdmin();
      await boss.get('/workspace', 400);
      const orgs = (await boss.get('/organizations', 200)) as Json[];
      const { id } = named(orgs, 'Alpine Build Co');
      const opened = await superAdmin(id);
      const workspace = await opened.get('/workspace', 200);
      expect(workspace.projects).toHaveLength(2);
      expect(workspace.members).toHaveLength(4);
      await (await superAdmin(workspace.projects[0].id)).get('/workspace', 400);
    });

    it('ignore X-Org-Id from anyone else', async () => {
      const boss = await superAdmin();
      const orgs = (await boss.get('/organizations', 200)) as Json[];
      const sneaky = await signIn(
        'amina@pmk.dev',
        named(orgs, 'Alpine Build Co').id,
      );
      const { organization } = await sneaky.get('/workspace', 200);
      expect(organization.name).toBe('Brightline Digital');
    });

    it('let admins change settings but not the plan', async () => {
      const amina = await admin();
      const org = await amina.patch('/organizations/current', 200, {
        currency: 'USD',
        plan: 'enterprise',
      });
      expect(org).toMatchObject({ currency: 'USD', plan: 'business' });
      await (await staff()).patch('/organizations/current', 403, {});
    });
  });

  describe('separation between organizations', () => {
    it('hides everything that belongs to another organization', async () => {
      const amina = await admin();
      const petra = await otherAdmin();
      const w = await amina.get('/workspace', 200);
      const id = (list: string) => w[list][0].id as string;

      expect((await petra.get('/workspace', 200)).projects).toHaveLength(2);
      await petra.get(`/users/${id('members')}`, 404);
      await petra.patch(`/users/${id('members')}`, 404, { name: 'X' });
      await petra.delete(`/users/${id('members')}`, 404);
      await petra.get(`/projects/${id('projects')}`, 404);
      await petra.delete(`/projects/${id('projects')}`, 404);
      await petra.get(`/tasks/${id('tasks')}`, 404);
      await petra.patch(`/tasks/${id('tasks')}`, 404, { title: 'X' });
      await petra.post(`/tasks/${id('tasks')}/comments`, 404, { body: 'X' });
      await petra.delete(`/tasks/${id('tasks')}`, 404);
      await petra.patch(`/milestones/${id('milestones')}`, 404, { done: true });
      await petra.post(`/sprints/${id('sprints')}/start`, 404);
      await petra.post(`/phases/${id('phases')}/approve`, 404);
      await petra.delete(`/time-entries/${id('timeEntries')}`, 404);
      await petra.delete(`/expenses/${id('expenses')}`, 404);
      await petra.patch(`/risks/${id('risks')}`, 404, { title: 'X' });
      for (const list of ['tasks', 'activities', 'expenses', 'time-entries']) {
        await petra.get(`/${list}?projectId=${id('projects')}`, 404);
      }
    });

    it('refuses references into another organization', async () => {
      const amina = await admin();
      const petra = await otherAdmin();
      const outsider = (await amina.get('/users', 200))[0].id as string;
      const foreign = (await amina.get('/projects', 200))[0].id as string;
      const { projects } = await petra.get('/workspace', 200);
      const { id } = projects[0];
      await petra.patch(`/projects/${id}`, 400, { ownerId: outsider });
      await petra.patch(`/projects/${id}`, 400, { memberIds: [outsider] });
      await petra.post('/tasks', 404, { projectId: foreign, title: 'X' });
      await petra.post('/tasks', 400, {
        projectId: id,
        title: 'X',
        assigneeId: outsider,
      });
    });
  });

  describe('members', () => {
    it('never include a password, and hide contact details from staff', async () => {
      const list = JSON.stringify(await (await admin()).get('/users', 200));
      expect(list).not.toContain('password');
      const seen = await (await staff()).get('/users', 200);
      expect(named(seen, 'Amina Koval')).not.toHaveProperty('email');
    });

    it('stay within the plan, also when added at the same moment', async () => {
      const petra = await otherAdmin(); // 4 of 5 seats used
      const results = await Promise.allSettled([
        petra.post('/users', 201, person(1)),
        petra.post('/users', 201, person(2)),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(await petra.get('/users', 200)).toHaveLength(5);
    });

    it('cannot raise their own role or appoint super admins', async () => {
      const amina = await admin();
      const list = (await amina.get('/users', 200)) as Json[];
      const me = named(list, 'Amina Koval').id as string;
      const sara = named(list, 'Sara Horvat').id as string;
      await amina.patch(`/users/${me}`, 403, { role: 'staff' });
      await amina.delete(`/users/${me}`, 403);
      await amina.patch(`/users/${sara}`, 400, { role: 'super_admin' });
      await amina.post('/users', 403, { ...person(1), role: 'super_admin' });
      await amina.post('/users', 409, { name: 'X', email: 'LUKA@pmk.dev' });
      const luka = await manager();
      await luka.post('/users', 403, { ...person(1), role: 'project_manager' });
      await luka.post('/users', 403, { ...person(1), role: 'admin' });
      await (await staff()).post('/users', 403, person(1));
    });

    it('can be created as staff by project managers, on their own projects', async () => {
      const luka = await manager();
      const web = named(await luka.get('/projects', 200), 'Website Redesign');
      const app = named(
        await (await admin()).get('/projects', 200),
        'Mobile App v2',
      );
      // Luka isn't on this project, so nothing is created
      await luka.post('/users', 404, { ...person(1), projectIds: [app.id] });
      const { user, temporaryPassword } = await luka.post('/users', 201, {
        ...person(1),
        projectIds: [web.id],
      });
      expect(user.role).toBe('staff');
      await request(server())
        .post('/api/auth/login')
        .send({ email: person(1).email, password: temporaryPassword })
        .expect(200);
      const { memberIds } = await luka.get(`/projects/${web.id}`, 200);
      expect(memberIds).toContain(user.id);
      // They can send new login details; changing or removing people stays with the admins
      await luka.post(`/users/${user.id}/reset-password`, 200, {});
      await luka.patch(`/users/${user.id}`, 403, { name: 'X' });
      await luka.delete(`/users/${user.id}`, 403);
    });

    it('are not removed while they manage a project', async () => {
      const amina = await admin();
      const list = (await amina.get('/users', 200)) as Json[];
      await amina.delete(`/users/${named(list, 'Luka Novak').id}`, 409);
      await amina.delete(`/users/${named(list, 'Sara Horvat').id}`, 204);
      const tasks = (await amina.get('/tasks', 200)) as Json[];
      expect(named(tasks, 'Pricing page layout').assigneeId).toBeNull();
    });

    it('save their own preferences piece by piece', async () => {
      const sara = await staff();
      await sara.patch('/users/me', 200, { preferences: { theme: 'dark' } });
      const me = await sara.patch('/users/me', 200, {
        title: 'Lead',
        role: 'admin',
        preferences: { hiddenWidgets: ['risks'] },
      });
      expect(me).toMatchObject({
        title: 'Lead',
        role: 'staff',
        preferences: { theme: 'dark', hiddenWidgets: ['risks'] },
      });
    });
  });

  describe('projects', () => {
    const project = (ownerId: string, methodology = 'waterfall') => ({
      name: 'Customer Portal',
      methodology,
      startDate: '2026-01-01',
      dueDate: '2026-06-30',
      ownerId,
    });

    it('show each role what it should see', async () => {
      const names = async (user: Awaited<ReturnType<typeof signIn>>) =>
        ((await user.get('/projects', 200)) as Json[]).map((p) => p.key).sort();
      expect(await names(await admin())).toEqual(['APP', 'DATA', 'MKT', 'WEB']);
      expect(await names(await manager())).toEqual(['DATA', 'MKT', 'WEB']);
      expect(await names(await staff())).toEqual(['APP', 'WEB']);
      const [first] = await (await staff()).get('/projects', 200);
      expect(first.budget).toBeNull();
      await (await staff()).get('/expenses', 403);
      await (await staff()).get('/risks', 403);
    });

    it('are created by admins, with standard phases where needed', async () => {
      const amina = await admin();
      const list = (await amina.get('/users', 200)) as Json[];
      const luka = named(list, 'Luka Novak').id as string;
      const created = await amina.post('/projects', 201, project(luka));
      expect(created).toMatchObject({ key: 'CP', memberIds: [luka] });
      expect(
        await amina.get(`/phases?projectId=${created.id}`, 200),
      ).toHaveLength(5);

      const sara = named(list, 'Sara Horvat').id as string;
      await amina.post('/projects', 400, project(sara));
      await amina.post('/projects', 400, {
        ...project(luka),
        dueDate: '2025-01-01',
      });
      const own = await (await manager()).post('/projects', 201, project(luka));
      expect(own.ownerId).toBe(luka);
      await (
        await manager()
      ).post('/projects', 403, project(named(list, 'Amina Koval').id));
      await (await staff()).post('/projects', 403, project(luka));
    });

    it('stay within the plan', async () => {
      const petra = await otherAdmin(); // 2 of 3 projects used
      const list = (await petra.get('/users', 200)) as Json[];
      const owner = named(list, 'Tomas Frei').id as string;
      await petra.post('/projects', 201, project(owner));
      await petra.post('/projects', 409, project(owner));
    });

    it('let the manager edit the team but not hand the project over', async () => {
      const luka = await manager();
      const users = (await luka.get('/users', 200)) as Json[];
      const david = named(users, 'David Mensah').id as string;
      const web = named(await luka.get('/projects', 200), 'Website Redesign');
      const updated = await luka.patch(`/projects/${web.id}`, 200, {
        memberIds: [...web.memberIds, david],
        budget: 25000.5,
      });
      expect(updated.memberIds).toContain(david);
      expect(updated.budget).toBe(25000.5);
      await luka.patch(`/projects/${web.id}`, 403, {
        ownerId: named(users, 'Amina Koval').id,
      });
      await luka.delete(`/projects/${web.id}`, 403);
      await (await admin()).delete(`/projects/${web.id}`, 204);
    });

    it('are deleted only after an admin agrees', async () => {
      const luka = await manager();
      const amina = await admin();
      const { id } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );
      const request = `/projects/${id}/deletion-request`;

      await luka.delete(`/projects/${id}`, 403);
      await (await staff()).post(request, 403);
      const asked = await luka.post(request, 200, { reason: ' Client left ' });
      expect(asked.deletionReason).toBe('Client left');
      expect(asked.deletionRequestedAt).toBeTruthy();
      await luka.post(request, 409);
      await luka.delete(`/projects/${id}`, 403);
      const seen = await (await staff()).get(`/projects/${id}`, 200);
      expect(seen.deletionRequestedAt).toBeNull();

      // Declined, asked again, withdrawn, asked again, approved
      const declined = await amina.delete(request, 200);
      expect(declined.deletionRequestedAt).toBeNull();
      await amina.delete(request, 409);
      await luka.post(request, 200, {});
      await luka.delete(request, 200);
      await luka.post(request, 200, {});
      await amina.delete(`/projects/${id}`, 204);
      await luka.get(`/projects/${id}`, 404);
      await (await otherAdmin()).delete(request, 404);
    });

    it('can all be cleared while members stay', async () => {
      const amina = await admin();
      await amina.delete('/workspace/projects', 204);
      const w = await amina.get('/workspace', 200);
      expect([w.projects.length, w.tasks.length, w.members.length]).toEqual([
        0, 0, 6,
      ]);
      const other = await (await otherAdmin()).get('/projects', 200);
      expect(other).toHaveLength(2);
    });
  });

  describe('tasks', () => {
    it('are filtered', async () => {
      const amina = await admin();
      const bugs = await amina.get('/tasks?priority=urgent&status=todo', 200);
      expect((bugs as Json[]).map((t) => t.title)).toEqual([
        'Fix broken links from migration',
      ]);
      expect(await amina.get('/tasks?q=100%25', 200)).toEqual([]);
      await amina.get('/tasks?status=nope', 400);
    });

    it('get their own number, also when created at the same moment', async () => {
      const luka = await manager();
      const { id } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );
      const created = (await Promise.all(
        [1, 2, 3, 4, 5].map((n) =>
          luka.post('/tasks', 201, { projectId: id, title: `T${n}` }),
        ),
      )) as Json[];
      expect(created.map((t) => t.number).sort()).toEqual([38, 39, 40, 41, 42]);
      expect(created[0]).toMatchObject({
        status: 'todo',
        priority: 'medium',
        subtasks: [],
        comments: [],
        labels: [],
        estimateHours: 0,
      });
    });

    it('let staff work on their own tasks only', async () => {
      const sara = await staff();
      const tasks = (await sara.get('/tasks', 200)) as Json[];
      const mine = named(tasks, 'Pricing page layout').id as string;
      const theirs = named(tasks, 'Illustration set for features').id as string;

      // Staff finish through a review (see below); managers mark tasks done
      await sara.patch(`/tasks/${mine}`, 403, { status: 'done' });
      const moved = await (
        await manager()
      ).patch(`/tasks/${mine}`, 200, { status: 'done' });
      expect(moved.completedAt).toBeTruthy();
      expect(
        (await sara.patch(`/tasks/${mine}`, 200, { status: 'in_progress' }))
          .completedAt,
      ).toBeNull();
      await sara.patch(`/tasks/${mine}`, 403, { title: 'X' });
      await sara.patch(`/tasks/${mine}`, 403, { status: 'backlog' }); // in a sprint
      await sara.delete(`/tasks/${mine}`, 403);
      await sara.post('/tasks', 403, { projectId: mine, title: 'X' });
      await sara.patch(`/tasks/${theirs}`, 403, { status: 'done' });
      // Teammates can comment on each other's tasks
      await sara.post(`/tasks/${theirs}/comments`, 201, { body: 'Hi' });

      const commented = await sara.post(`/tasks/${mine}/comments`, 201, {
        body: ' On it ',
      });
      expect(commented.comments.at(-1).body).toBe('On it');
      const added = await sara.post(`/tasks/${mine}/subtasks`, 201, {
        title: 'Check copy',
      });
      const sub = added.subtasks.at(-1) as Json;
      const ticked = await sara.patch(
        `/tasks/${mine}/subtasks/${sub.id}`,
        200,
        { done: true },
      );
      expect(ticked.subtasks.at(-1)).toMatchObject({ done: true });
      await sara.delete(`/tasks/${theirs}/subtasks/${sub.id}`, 403);
      await sara.delete(`/tasks/${mine}/subtasks/${sub.id}`, 200);
    });

    it('are placed between their neighbors', async () => {
      const amina = await admin();
      const { id } = named(await amina.get('/projects', 200), 'Mobile App v2');
      const column = async () =>
        (await amina.get(
          `/tasks?projectId=${id}&status=in_progress`,
          200,
        )) as Json[];
      const [first, second] = await column();
      const all = (await amina.get('/tasks', 200)) as Json[];
      const push = named(all, 'Push notification service');
      await amina.post(`/tasks/${push.id}/move`, 200, {
        status: 'in_progress',
        prevId: first.id,
        nextId: second.id,
      });
      expect((await column()).map((t) => t.id).slice(0, 3)).toEqual([
        first.id,
        push.id,
        second.id,
      ]);
    });

    it('drop what belongs to the old project when they move to another', async () => {
      const amina = await admin();
      const tasks = (await amina.get('/tasks', 200)) as Json[];
      const projects = (await amina.get('/projects', 200)) as Json[];
      const task = named(tasks, 'Homepage hero & navigation');
      const moved = await amina.patch(`/tasks/${task.id}`, 200, {
        projectId: named(projects, 'Data Platform Migration').id,
      });
      // Sara isn't on that project's team
      expect(moved).toMatchObject({
        sprintId: null,
        milestoneId: null,
        assigneeId: null,
      });
    });

    it('check their input', async () => {
      const luka = await manager();
      const { id } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );
      const bad = [
        { title: '  ' },
        { title: 'X', startDate: '2026-02-30' },
        { title: 'X', startDate: '2026-02-02', dueDate: '2026-02-01' },
        { title: 'X', status: null },
        { title: 'X', storyPoints: 1.5 },
      ];
      for (const body of bad) {
        await luka.post('/tasks', 400, { projectId: id, ...body });
      }
      await luka.get('/tasks/not-an-id', 400);
    });
  });

  describe('sprints', () => {
    it('run one at a time and carry unfinished work over', async () => {
      const luka = await manager();
      const w = await luka.get('/workspace', 200);
      const s3 = named(w.sprints, 'Sprint 3');
      const s4 = named(w.sprints, 'Sprint 4');

      await luka.post(`/sprints/${s4.id}/start`, 409);
      await luka.delete(`/sprints/${s3.id}`, 409);
      await (await staff()).post(`/sprints/${s3.id}/complete`, 403, {});
      await luka.post(`/sprints/${s3.id}/complete`, 400, { moveTo: s3.id });
      const done = await luka.post(`/sprints/${s3.id}/complete`, 200, {
        moveTo: s4.id,
      });
      expect(done).toMatchObject({
        status: 'completed',
        committedPoints: 20,
        completedPoints: 5,
      });

      const tasks = (await luka.get('/tasks', 200)) as Json[];
      expect(named(tasks, 'Pricing page layout').sprintId).toBe(s4.id);
      expect(named(tasks, 'Footer & legal pages').sprintId).toBe(s3.id);

      // Planned for next week; starting it early brings the dates forward
      const started = await luka.post(`/sprints/${s4.id}/start`, 200);
      expect(started.status).toBe('active');
      expect(started.startDate < s4.startDate).toBe(true);
      await luka.patch(
        `/tasks/${named(tasks, 'Stakeholder review session').id}`,
        409,
        {
          sprintId: s3.id,
        },
      );
    });

    it('treat the backlog as "not in a sprint"', async () => {
      const luka = await manager();
      const w = await luka.get('/workspace', 200);
      const { id } = named(w.tasks, 'Accessibility audit (WCAG AA)');
      const sprintId = named(w.sprints, 'Sprint 4').id as string;
      expect(await luka.patch(`/tasks/${id}`, 200, { sprintId })).toMatchObject(
        { status: 'todo', sprintId },
      );
      expect(
        await luka.patch(`/tasks/${id}`, 200, { status: 'backlog' }),
      ).toMatchObject({ status: 'backlog', sprintId: null });
    });

    it('are created, edited and deleted', async () => {
      const luka = await manager();
      const { id } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );
      const dates = { startDate: '2027-02-01', endDate: '2027-02-14' };
      const sprint = await luka.post('/sprints', 201, {
        projectId: id,
        name: 'Sprint 5',
        ...dates,
      });
      expect(sprint).toMatchObject({ ...dates, status: 'planned', goal: '' });
      await luka.post(`/sprints/${sprint.id}/start`, 409); // nothing planned
      await luka.patch(`/sprints/${sprint.id}`, 400, { endDate: '2027-01-01' });
      await luka.patch(`/sprints/${sprint.id}`, 200, { goal: 'Ship it' });
      await luka.delete(`/sprints/${sprint.id}`, 204);
    });
  });

  describe('phases', () => {
    it('open one after the other', async () => {
      const luka = await manager();
      const w = await luka.get('/workspace', 200);
      const design = named(w.phases, 'Design').id as string;
      const migration = named(w.phases, 'Migration').id as string;
      const runbook = named(w.tasks, 'Migration runbook').id as string;
      const start = { status: 'in_progress' };

      const refused = await luka.patch(`/tasks/${runbook}`, 409, start);
      expect(refused.message).toBe(
        "“Migration” can't start until “Design” is approved.",
      );
      await luka.post(`/tasks/${runbook}/move`, 409, start);
      await luka.post(`/phases/${design}/approve`, 409); // open tasks
      await luka.post(`/phases/${migration}/approve`, 409); // out of order

      for (const title of [
        'Inventory legacy ETL jobs',
        'Choose warehouse vendor',
      ]) {
        await luka.patch(`/tasks/${named(w.tasks, title).id}`, 200, {
          status: 'done',
        });
      }
      const approved = await luka.post(`/phases/${design}/approve`, 200);
      expect(approved.approvedById).toBe(w.me.id);
      await luka.post(`/phases/${design}/reopen`, 200);
      await luka.post(`/phases/${design}/approve`, 200);
      await luka.patch(`/tasks/${runbook}`, 200, start);
      await luka.post(`/phases/${design}/reopen`, 409); // work has begun
      await luka.delete(`/phases/${design}`, 409);
    });

    it('are added at the end, edited and deleted', async () => {
      const luka = await manager();
      const { id } = named(
        await luka.get('/projects', 200),
        'Data Platform Migration',
      );
      const phase = await luka.post('/phases', 201, {
        projectId: id,
        name: 'Aftercare',
        startDate: '2027-04-01',
        dueDate: '2027-04-30',
      });
      expect(phase).toMatchObject({ order: 6, approvedAt: null });
      await luka.patch(`/phases/${phase.id}`, 200, { deliverable: 'Report' });
      await luka.delete(`/phases/${phase.id}`, 204);
    });
  });

  describe('time', () => {
    it('is logged for yourself, or by managers for others', async () => {
      const sara = await staff();
      const w = await sara.get('/workspace', 200);
      const taskId = named(w.tasks, 'Pricing page layout').id as string;
      const david = named(w.members, 'David Mensah').id as string;
      const entry = { taskId, date: '2026-12-01', hours: 1.25 };
      const logged = await sara.post('/time-entries', 201, entry);
      expect(logged).toMatchObject({
        memberId: w.me.id,
        hours: 1.25,
        billable: true,
        note: '',
      });
      await sara.post('/time-entries', 403, { ...entry, memberId: david });
      await sara.post('/time-entries', 400, { ...entry, hours: 25 });
      await sara.post('/time-entries', 403, {
        ...entry,
        taskId: named(w.tasks, 'Local database schema').id,
      });
      const amina = await admin();
      const other = await amina.post('/time-entries', 201, {
        ...entry,
        memberId: david,
      });
      await sara.delete(`/time-entries/${other.id}`, 403);
      await sara.delete(`/time-entries/${logged.id}`, 204);
      const week = `/time-entries?memberId=${david}&from=2026-12-01&to=2026-12-01`;
      expect(await amina.get(week, 200)).toContainEqual(
        expect.objectContaining({ id: other.id }),
      );
    });

    it('is logged once when a timer stops', async () => {
      const sara = await staff();
      const tasks = (await sara.get('/tasks', 200)) as Json[];
      const taskId = named(tasks, 'Pricing page layout').id as string;
      const { timer } = await sara.post('/timer/start', 200, { taskId });
      expect(timer.taskId).toBe(taskId);
      const stops = await Promise.all([
        sara.post('/timer/stop', 200, { date: '2026-12-17' }),
        sara.post('/timer/stop', 200, { date: '2026-12-17' }),
      ]);
      const entries = stops.map((s: Json) => s.entry).filter(Boolean);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ hours: 0.05, note: 'Timer' });
      expect(await sara.get('/timer', 200)).toEqual({ timer: null });
    });
  });

  describe('milestones, expenses and risks', () => {
    it('are managed by project managers', async () => {
      const luka = await manager();
      const sara = await staff();
      const { id: projectId } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );

      const milestone = { projectId, title: 'Go live', dueDate: '2027-01-11' };
      await sara.post('/milestones', 403, milestone);
      const m = await luka.post('/milestones', 201, milestone);
      expect(
        await luka.patch(`/milestones/${m.id}`, 200, { done: true }),
      ).toMatchObject({ ...milestone, done: true });
      await luka.delete(`/milestones/${m.id}`, 204);

      const expense = {
        projectId,
        title: 'Fonts',
        category: 'Software',
        amount: 99.9,
        date: '2026-12-01',
      };
      await sara.post('/expenses', 403, expense);
      const e = await luka.post('/expenses', 201, expense);
      expect(e).toMatchObject(expense);
      await luka.post('/expenses', 400, { ...expense, amount: -1 });
      await luka.delete(`/expenses/${e.id}`, 204);

      const risk = {
        projectId,
        kind: 'risk',
        title: 'Late copy',
        probability: 'high',
        impact: 'low',
      };
      const r = await luka.post('/risks', 201, risk);
      expect(r).toMatchObject({ ...risk, status: 'open', ownerId: null });
      await luka.patch(`/risks/${r.id}`, 200, { status: 'closed' });
      await luka.delete(`/risks/${r.id}`, 204);
    });
  });

  describe('workspace', () => {
    it('loads everything a staff member may see in one request', async () => {
      const w = await (await staff()).get('/workspace', 200);
      expect(w.organization.name).toBe('Brightline Digital');
      expect(w.me).toMatchObject({ name: 'Sara Horvat', preferences: {} });
      expect(w.projects).toHaveLength(2);
      expect(w.expenses).toEqual([]);
      expect(w.risks).toEqual([]);
      const visible = new Set(w.projects.map((p: Json) => p.id));
      for (const list of [
        'tasks',
        'milestones',
        'sprints',
        'phases',
        'activities',
      ]) {
        expect(w[list].every((x: Json) => visible.has(x.projectId))).toBe(true);
      }
    });

    it('records what happened', async () => {
      const luka = await manager();
      const { id } = named(
        await luka.get('/projects', 200),
        'Website Redesign',
      );
      await luka.post('/tasks', 201, { projectId: id, title: 'New thing' });
      const [latest] = await luka.get('/activities?limit=1', 200);
      expect(latest.message).toBe('created WEB-38 “New thing”');
    });
  });
});
