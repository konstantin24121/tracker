/** English UI copy. Keys are stable identifiers; values are user-facing strings. */
export const dictionaryEn = {
  'common.loading': 'Loading',
  'common.loadingEllipsis': 'Loading…',
  'common.send': 'Send',
  'common.search': 'Search',
  'common.none': 'none',
  'common.signOut': 'Sign out',
  'common.logOut': 'Log out',
  'common.profile': 'Profile',
  'common.settings': 'Settings',

  'source.jira': 'Jira',
  'source.gitlab': 'GitLab',
  'source.slack': 'Slack',

  'login.title': 'See the whole process',
  'login.subtitle': 'Tasks from Jira, GitLab, and Slack, organized by your own flow.',
  'login.google': 'Continue with Google',
  'login.apple': 'Continue with Apple',
  'login.or': 'OR',
  'login.emailPlaceholder': 'Enter your email',
  'login.email': 'Continue with email',
  'login.privacy': "By continuing, you acknowledge Tacker's Privacy Policy.",
  'login.downloadDesktop': 'Download desktop app',
  'login.error.oauth_denied': 'Sign-in was cancelled.',
  'login.error.oauth_state_mismatch': 'The sign-in session has expired. Try again.',
  'login.error.oauth_exchange_failed': 'Google did not confirm sign-in. Try again.',
  'login.error.email_not_verified': 'The Google account email is not verified.',
  'login.error.email_domain_not_allowed': 'Sign-in from this email domain is not allowed.',
  'login.error.oauth_not_configured': 'Google sign-in is not configured on the server.',

  'auth.serverUnreachable': 'Could not reach the server',

  'home.section.flows': 'Flows',
  'home.section.tasks': 'Tasks',
  'home.section.connections': 'Connections',
  'home.newFlow': 'New flow',
  'home.recent': 'Recent',
  'home.noFlowsYet': 'No flows yet',
  'home.hidePanel': 'Hide panel',
  'home.showPanel': 'Show panel',
  'home.sourceNotConnected': 'Source is not connected',
  'home.connectionsHint':
    'Connections will appear at the next stage. Source credentials will stay on the server.',
  'home.agentPlaceholder':
    'The agent conversation will appear later. You can describe your process now; the text will stay in this session.',
  'home.flowsGreeting': 'Hello, {{name}}',
  'home.flowsEmptyDescription':
    'There are no flows yet. Describe your process below, and the agent will place tasks on stages and check requirements.',
  'home.tasksEmptyTitle': 'No tasks yet',
  'home.tasksEmptyDescription':
    'When the first flow and sync are in place, a board by stage will appear here.',
  'home.connectionsEmptyTitle': 'No connections',
  'home.connectionsEmptyDescription':
    'Jira, GitLab, and Slack are connected separately. Tokens will not be sent to the frontend.',
  'home.composerPlaceholder': 'Describe your process or ask about tasks',
  'home.composerHint': 'Enter to send, Shift+Enter for a new line',

  'settings.title': 'Settings',
  'settings.close': 'Close settings',
  'settings.edit': 'Edit',
  'settings.localOnly': 'Local only',
  'settings.section.account': 'Account',
  'settings.section.appearance': 'Appearance',
  'settings.section.notifications': 'Notifications',
  'settings.section.connections': 'Connections',
  'settings.section.privacy': 'Privacy',
  'settings.account.name': 'Name',
  'settings.account.email': 'Email',
  'settings.account.instructions': 'Personal instructions',
  'settings.account.instructionsHint':
    'Notes the agent will use when it helps with your flows. This is a placeholder.',
  'settings.account.autoMemory': 'Auto memory',
  'settings.account.autoMemoryHint':
    'Tacker can remember how you like stages and requirements to be checked.',
  'settings.appearance.theme': 'Theme',
  'settings.appearance.themeHint': 'The interface currently uses the dark theme.',
  'settings.appearance.themeDark': 'Dark',
  'settings.appearance.compactSidebar': 'Compact sidebar',
  'settings.appearance.compactSidebarHint': 'Reduce spacing in the left sidebar.',
  'settings.notifications.emailDigest': 'Email digest',
  'settings.notifications.emailDigestHint': 'A summary of flow activity sent to your inbox.',
  'settings.notifications.desktopAlerts': 'Desktop alerts',
  'settings.notifications.desktopAlertsHint': 'Show a notification when a requirement changes.',
  'settings.connections.connect': 'Connect',
  'settings.privacy.shareUsage': 'Share usage data',
  'settings.privacy.shareUsageHint': 'Help improve Tacker with anonymous product usage.',
  'settings.privacy.credentials': 'Source credentials',
  'settings.privacy.credentialsHint':
    'Tokens stay on the server and are never sent to the frontend.',
} as const;

export type DictionaryKey = keyof typeof dictionaryEn;
