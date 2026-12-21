// Owner: P4 · Records and launch
// Names and keys for what the seed creates on a site. Change here, nowhere else.
export const JIRA_PROJECT = {
  key: 'PGS',
  name: 'PharmaGuard Shortage Response',
  description: 'Drug-shortage incidents and transfer tasks created by PharmaGuard. Sample data for a synthetic hospital network.',
};

// Tried in order: JSM IT service management, generic JSM, classic JSM ITSM, then plain Jira for sites without JSM.
// New sites on the Service Collection plans reject both "simplified" JSM templates ("The project template specified
// does not exist") but accept the classic ITSM one, which has an Incident type; without it they fell back to plain Jira.
export const PROJECT_TEMPLATES = [
  { projectTypeKey: 'service_desk', projectTemplateKey: 'com.atlassian.servicedesk:simplified-it-service-management', kind: 'jsm' },
  { projectTypeKey: 'service_desk', projectTemplateKey: 'com.atlassian.servicedesk:simplified-general-service-desk-it', kind: 'jsm' },
  { projectTypeKey: 'service_desk', projectTemplateKey: 'com.atlassian.servicedesk:itil-v2-service-desk-project', kind: 'jsm' },
  { projectTypeKey: 'business', projectTemplateKey: 'com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking', kind: 'jira' },
  { projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', kind: 'jira' },
];

export const INCIDENT_TYPE_PREFERENCE = ['incident', '[system] incident', 'task', 'bug'];
export const TASK_TYPE_PREFERENCE = ['task', '[system] service request', 'incident'];

export const CONFLUENCE_SPACE = {
  key: 'PGPOL',
  name: 'PharmaGuard Sample Policies',
  description: 'Sample pharmacy policies and incident briefs for the PharmaGuard demo. Synthetic content, not real hospital policy.',
};
export const POLICY_PARENT_TITLE = 'PharmaGuard Sample Policies';
export const BRIEF_PARENT_TITLE = 'PharmaGuard Incident Briefs';

export const LABELS = { app: 'pharmaguard', incident: 'drug-shortage', transfer: 'drug-transfer' };

// PG-TR §3.3: picked up within 4 hours of approval.
export const PICKUP_HOURS = 4;
