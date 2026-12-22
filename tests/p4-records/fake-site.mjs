// Area: Records and launch
// In-memory Atlassian site + Forge KVS for records tests. Implements only the endpoints records calls.
export function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(k) {
      return data.has(k) ? structuredClone(data.get(k)) : undefined;
    },
    async set(k, v) {
      data.set(k, structuredClone(v));
    },
    async delete(k) {
      data.delete(k);
    },
  };
}

export function fakeSite(opts = {}) {
  const site = {
    calls: [],
    spaces: [],
    pages: [],
    projects: [],
    projectProperties: new Map(),
    issues: [],
    links: [],
    comments: [],
    issueTypes: [
      { id: '1', name: 'Sub-task', subtask: true },
      { id: '2', name: 'Task', subtask: false },
      { id: '3', name: '[System] Incident', subtask: false },
    ],
    rejectTemplates: [],
    projectCreateStatus: null, // e.g. 403
    labelsHidden: false,
    failIssueCreateAfter: Infinity, // number of successful issue creates before failing
    issueCreateStatus: null,
    noRelatesLink: false,
    linkThrows: 0, // number of issueLink calls that throw (like a network error) before working
    issueGetStatus: null, // e.g. 500 or 404: what GET /issue/{key} returns instead of the issue
    issueGetThrows: false, // GET /issue/{key} throws (network error)
    admins: ['acc-lead'], // accounts with the ADMINISTER global permission
    projectUsers: ['acc-lead', 'acc-pharmacist'], // accounts with every project permission in every project
    permissionCheckStatus: null, // e.g. 401 when the read:permission:jira scope is missing
    confluenceStatus: null, // e.g. 403: every Confluence call fails as when the app isn't installed in Confluence
    appAccountId: 'app-pharmaguard', // author of the pages and versions the app writes
    // Workflow transitions every issue offers (GET/POST /issue/{key}/transitions). The category is the status it moves to.
    // Done transitions carry Jira's resolution metadata (GET ?expand=transitions.fields), so closing must send one.
    transitions: [
      { id: '11', name: 'In Progress', to: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } },
      {
        id: '31',
        name: 'Done',
        to: { name: 'Done', statusCategory: { key: 'done' } },
        fields: {
          resolution: {
            required: true,
            name: 'Resolution',
            allowedValues: [
              { id: '10000', name: 'Done' },
              { id: '10001', name: "Won't Do" },
              { id: '10002', name: 'Duplicate' },
            ],
          },
        },
      },
      {
        id: '41',
        name: "Won't Do",
        to: { name: "Won't Do", statusCategory: { key: 'done' } },
        fields: {
          resolution: {
            required: true,
            name: 'Resolution',
            allowedValues: [
              { id: '10000', name: 'Done' },
              { id: '10001', name: "Won't Do" },
              { id: '10002', name: 'Duplicate' },
            ],
          },
        },
      },
    ],
    transitionStatus: null, // e.g. 400: POST /transitions fails (a required field on the transition screen)
    // A project automation rule that reopens a done issue after it is commented: 'public' (only public comments, like
    // JSM's reopen-on-customer-comment rules), 'any', or null. It runs just after the next move to done (#83).
    reopenOnComment: null,
    reopenEveryClose: false, // a rule that reopens an issue every time it moves to done
    ...opts,
  };

  const route = (strings, ...vals) => {
    let s = strings[0];
    vals.forEach((v, i) => (s += (v instanceof URLSearchParams ? v.toString() : encodeURIComponent(String(v))) + strings[i + 1]));
    return s;
  };
  const resp = (status, data) => ({ ok: status >= 200 && status < 300, status, data });

  async function handle(product, path, { method = 'GET', body } = {}) {
    site.calls.push(`${product} ${method} ${path}`);
    const url = new URL(`https://site${path}`);
    const p = url.pathname;
    const q = url.searchParams;
    let m;
    if (product === 'confluence') {
      if (site.confluenceStatus) return resp(site.confluenceStatus, { code: site.confluenceStatus, message: 'The app is not installed on this instance' });
      if (method === 'GET' && p === '/wiki/api/v2/spaces') return resp(200, { results: site.spaces.filter((s) => s.key === q.get('keys')) });
      if (method === 'POST' && p === '/wiki/api/v2/spaces') {
        const sp = { id: String(100 + site.spaces.length), key: body.key, name: body.name, homepageId: '900' };
        site.spaces.push(sp);
        return resp(200, sp);
      }
      if (method === 'GET' && p === '/wiki/api/v2/pages') {
        const withBody = q.get('body-format') === 'storage';
        const found = site.pages.filter((x) => x.spaceId === q.get('space-id') && x.title === q.get('title'));
        return resp(200, {
          results: found.map((x) => ({
            ...x,
            version: x.version ?? { number: 1 },
            ...(withBody ? { body: { storage: { value: x.body.value, representation: 'storage' } } } : {}),
          })),
        });
      }
      if ((m = p.match(/^\/wiki\/api\/v2\/pages\/([^/]+)$/))) {
        const pg = site.pages.find((x) => x.id === m[1]);
        if (!pg) return resp(404, { message: 'Page not found' });
        const version = pg.version ?? { number: 1 };
        if (method === 'GET') return resp(200, { ...pg, version, body: { storage: { value: pg.body.value, representation: 'storage' } } });
        if (method === 'PUT') {
          if (body.version?.number !== version.number + 1) return resp(409, { message: 'Version conflict' });
          Object.assign(pg, { title: body.title, body: body.body, version: { ...body.version, authorId: site.appAccountId } });
          return resp(200, pg);
        }
      }
      if (method === 'POST' && p === '/wiki/api/v2/pages') {
        if (body.body?.representation !== 'storage') return resp(400, { errors: [{ title: 'bad representation' }] });
        const pg = {
          id: String(5000 + site.pages.length),
          ...body,
          authorId: site.appAccountId,
          version: { number: 1, authorId: site.appAccountId },
          _links: { webui: `/spaces/PGPOL/pages/${5000 + site.pages.length}` },
        };
        site.pages.push(pg);
        return resp(200, pg);
      }
    }
    if (product === 'jira') {
      if (method === 'POST' && p === '/rest/api/3/permissions/check') {
        if (site.permissionCheckStatus) return resp(site.permissionCheckStatus, { errorMessages: ['scope does not match'] });
        const globalPermissions = (body.globalPermissions ?? []).filter((g) => g === 'ADMINISTER' && site.admins.includes(body.accountId));
        const projectPermissions = (body.projectPermissions ?? []).flatMap((pp) =>
          site.projectUsers.includes(body.accountId) ? pp.permissions.map((permission) => ({ permission, projects: pp.projects, issues: [] })) : []
        );
        return resp(200, { globalPermissions, projectPermissions });
      }
      if (method === 'GET' && p === '/rest/api/3/serverInfo') return resp(200, { baseUrl: 'https://demo.atlassian.net' });
      if ((m = p.match(/^\/rest\/api\/3\/project\/([^/]+)\/properties\/([^/]+)$/))) {
        const project = site.projects.find((x) => x.id === m[1] || x.key === m[1]);
        if (!project) return resp(404, { errorMessages: ['No project could be found'] });
        const key = `${project.id}:${decodeURIComponent(m[2])}`;
        if (method === 'GET') {
          return site.projectProperties.has(key)
            ? resp(200, { key: m[2], value: structuredClone(site.projectProperties.get(key)) })
            : resp(404, { errorMessages: ['Property not found'] });
        }
        if (method === 'PUT') {
          const status = site.projectProperties.has(key) ? 200 : 201;
          site.projectProperties.set(key, structuredClone(body));
          return resp(status, {});
        }
        if (method === 'DELETE') return site.projectProperties.delete(key) ? resp(204, null) : resp(404, {});
      }
      if (method === 'GET' && (m = p.match(/^\/rest\/api\/3\/project\/([^/]+)$/))) {
        const pr = site.projects.find((x) => x.key === m[1]);
        return pr ? resp(200, pr) : resp(404, { errorMessages: ['No project could be found'] });
      }
      if (method === 'POST' && p === '/rest/api/3/project') {
        if (site.projectCreateStatus) return resp(site.projectCreateStatus, { errorMessages: ['You do not have permission'] });
        if (!body.leadAccountId) return resp(400, { errors: { leadAccountId: 'required' } });
        if (site.rejectTemplates.includes(body.projectTemplateKey)) return resp(400, { errors: { projectTemplateKey: 'invalid' } });
        site.projects.push({ id: '10001', key: body.key, name: body.name, projectTypeKey: body.projectTypeKey });
        return resp(201, { id: 10001, key: body.key });
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/createmeta\/[^/]+\/issuetypes$/.test(p)) return resp(200, { issueTypes: site.issueTypes });
      if (method === 'POST' && p === '/rest/api/3/issue') {
        if (site.labelsHidden && body.fields.labels) return resp(400, { errors: { labels: "Field 'labels' cannot be set." } });
        if (site.issueCreateStatus) return resp(site.issueCreateStatus, { errorMessages: ['Issue creation rejected'] });
        if (site.issues.length >= site.failIssueCreateAfter) return resp(500, { errorMessages: ['Jira is having a moment'] });
        const n = (site.issueCounter = (site.issueCounter ?? 0) + 1); // like Jira, keys are never reused
        const is = { id: String(20000 + n), key: `${body.fields.project.key}-${n}`, fields: body.fields, status: 'new', created: site.created ?? '2026-12-19T09:30:12.345+0000' };
        site.issues.push(is);
        return resp(201, { id: is.id, key: is.key });
      }
      if (method === 'GET' && p === '/rest/api/3/search/jql') {
        const jql = q.get('jql');
        const label = jql.match(/labels = "([^"]+)"/)?.[1];
        const found = site.issues
          .filter((is) => ((is.fields.labels ?? []).includes(label) || is.fields.summary.startsWith('Drug shortage: ')) && is.status !== 'done')
          .sort((a, b) => Number(b.id) - Number(a.id))
          .map((is) => ({ id: is.id, key: is.key, fields: { summary: is.fields.summary, labels: is.fields.labels } }));
        return resp(200, { issues: found.slice(0, Number(q.get('maxResults') ?? 50)) });
      }
      if (method === 'POST' && p === '/rest/api/3/issueLink') {
        if (site.linkThrows > 0) {
          site.linkThrows--;
          throw new Error('socket hang up');
        }
        if (site.noRelatesLink) return resp(404, { errorMessages: ["No issue link type with name 'Relates' found."] });
        site.links.push(body);
        return resp(201, null);
      }
      if ((m = p.match(/^\/rest\/api\/3\/issue\/([^/]+)\/transitions$/))) {
        const is = site.issues.find((x) => x.key === m[1]);
        if (!is) return resp(404, { errorMessages: ['Issue does not exist'] });
        if (method === 'GET') return resp(200, { transitions: site.transitions });
        if (site.transitionStatus) return resp(site.transitionStatus, { errors: { resolution: 'Resolution is required.' } });
        const t = site.transitions.find((x) => x.id === body.transition?.id);
        if (!t) return resp(400, { errorMessages: ['Transition id is not valid'] });
        const meta = t.fields?.resolution;
        const provided = body.fields?.resolution;
        if (meta?.required && !provided) return resp(400, { errors: { resolution: 'Resolution is required.' } });
        let resolutionName = null;
        if (provided) {
          if (meta) {
            const allowed = meta.allowedValues ?? [];
            const match = allowed.find(
              (v) => (provided.name !== undefined && v.name === provided.name) || (provided.id !== undefined && String(v.id) === String(provided.id))
            );
            if (allowed.length && !match) return resp(400, { errors: { resolution: 'Resolution is not valid for this transition.' } });
            resolutionName = match?.name ?? provided.name ?? null;
          } else {
            resolutionName = provided.name ?? null;
          }
        }
        is.status = t.to.statusCategory.key;
        is.transitionedTo = t.name;
        if (provided) is.resolution = resolutionName ?? provided.id ?? null;
        if (is.status === 'done' && (is.reopenQueued || site.reopenEveryClose)) {
          is.reopenQueued = false;
          is.status = 'indeterminate';
          is.transitionedTo = 'Reopened';
          delete is.resolution;
          is.reopenedTimes = (is.reopenedTimes ?? 0) + 1;
        }
        return resp(204, null);
      }
      if (method === 'POST' && (m = p.match(/^\/rest\/api\/3\/issue\/([^/]+)\/comment$/))) {
        const internal = (body.properties ?? []).some((pr) => pr.key === 'sd.public.comment' && pr.value?.internal === true);
        site.comments.push({ key: m[1], body: body.body, internal });
        const commented = site.issues.find((x) => x.key === m[1]);
        if (commented && (site.reopenOnComment === 'any' || (site.reopenOnComment === 'public' && !internal))) commented.reopenQueued = true;
        return resp(201, { id: String(site.comments.length) });
      }
      if (method === 'GET' && (m = p.match(/^\/rest\/api\/3\/issue\/([^/]+)$/))) {
        if (site.issueGetThrows) throw new Error('ETIMEDOUT');
        if (site.issueGetStatus) return resp(site.issueGetStatus, { errorMessages: [`fake ${site.issueGetStatus}`] });
        const is = site.issues.find((x) => x.key === m[1]);
        return is ? resp(200, {
          id: is.id,
          key: is.key,
          fields: {
            status: { statusCategory: { key: is.status } },
            project: site.projects.find((project) => project.key === is.fields.project.key),
            summary: is.fields.summary,
            labels: is.fields.labels ?? [],
            description: is.fields.description,
            created: is.created,
            // Like Jira: each link names the other issue, as inwardIssue or outwardIssue.
            issuelinks: site.links.flatMap((l) =>
              l.outwardIssue.key === is.key ? [{ inwardIssue: { key: l.inwardIssue.key } }] : l.inwardIssue.key === is.key ? [{ outwardIssue: { key: l.outwardIssue.key } }] : []
            ),
          },
        }) : resp(404, { errorMessages: ['Issue does not exist'] });
      }
    }
    return resp(500, { message: `fake site: unhandled ${product} ${method} ${p}` });
  }

  const client = { route, jira: (path, o) => handle('jira', path, o), confluence: (path, o) => handle('confluence', path, o) };
  return { site, client };
}
