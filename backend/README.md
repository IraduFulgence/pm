<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

Copy `.env.example` to `.env` and fill it in. The tables are created on the first start.

```bash
# first super admin (SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD and SEED_ADMIN_NAME change the defaults)
$ npm run seed

# the frontend's demo organizations; every account uses password123
$ npm run seed:demo
```

Every endpoint is described in [API.md](API.md).

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests; they empty their own database, pm_db_test (create it once: createdb pm_db_test)
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Email

New members get their login details by email, managers can send new ones or set a password from the Team page, anyone can reset a forgotten password from the sign-in page, and everyone gets a daily email with their overdue, due-today and other open tasks (managers also see what's overdue in their projects). People turn the daily email off in Settings; admins can send a test email there.

| Variable | What |
| --- | --- |
| `BREVO_API_KEY` | Send through [Brevo](https://www.brevo.com)'s HTTP API. Its free plan allows 300 emails a day; verify the sender address in Brevo first. |
| `RESEND_API_KEY` | Or through [Resend](https://resend.com), which needs a verified domain to email anyone but yourself. |
| `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Or any SMTP server. **Not on Render's free plan, which blocks SMTP ports**: use Brevo or Resend there. |
| `MAIL_FROM` | The sender, such as `PMK <no-reply@yourdomain.com>` |
| `FRONTEND_URL` | Where links in emails point, such as `https://pmk-blush.vercel.app`. Defaults to the first `CORS_ORIGIN`. |
| `MAIL_PROVIDER` | Only to override the choice above: `brevo`, `resend`, `smtp` or `log` |
| `REMINDER_HOUR` (7), `REMINDER_TIME_ZONE` (`Europe/Ljubljana`) | When the daily email goes out. `REMINDERS=off` stops it. |
| `CRON_SECRET` | Turns on `POST /api/reminders/run` for an outside scheduler |

Without a provider nothing is sent: emails go to the log (with their text outside production), and the screens show managers the password to pass on.

The server checks every 10 minutes whether the day's emails are due and sends each person at most one a day. A free Render instance sleeps when idle, so the `Daily task reminders` GitHub workflow calls `/api/reminders/run` each morning, which also wakes it. It needs the repository secrets `CRON_SECRET` (the same value as on Render) and `BACKEND_URL` (such as `https://pm-gfs1.onrender.com`); without them it does nothing.

## Files

Task and comment attachments are kept in PostgreSQL, so nothing else needs setting up and they survive Render's restarts. Each file can be up to 10 MB, and each plan has a storage limit (Starter 500 MB, Business 5 GB, Enterprise unlimited). Neon's free plan holds 0.5 GB in all, so move to a bigger database plan, or to object storage such as S3 or Cloudflare R2, before customers upload much.

## Deployment

The Render service is described in the repository-root `render.yaml`. Create the
Blueprint in Render and set `DATABASE_URL` to the Neon pooled connection string
and `CORS_ORIGIN` to the deployed frontend origin. `JWT_SECRET` is generated by
Render when the Blueprint is applied.

The `Backend CI and Render Deploy` GitHub Actions workflow runs lint, tests and a
production build for backend changes and pull requests. After those checks pass
on `main`, it triggers the Render deploy hook. Add the service's deploy hook URL
as the repository Actions secret `RENDER_DEPLOY_HOOK_URL`. The Render service
has automatic Git deploys disabled so production deploys go through Actions.

The health check is available at `/api/health`. Database schema synchronization
is currently managed by TypeORM at application startup; migrations are not yet
configured.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
