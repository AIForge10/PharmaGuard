# Shared list of AI-agent / bot identities. Sourced by the git hooks and by CI.
# A commit whose author, committer or Co-authored-by trailer matches this pattern
# would make that agent show up in GitHub's contributor list, so we strip or block it.
# Case-insensitive extended regex. Add new agents here, in one place.
AGENT_PATTERN='claude|anthropic|copilot|cursor(agent)?|codeium|windsurf|devin|aider|gemini|openai|chatgpt|codex|tabnine|codewhisperer|amazon q|sourcegraph|cody|sweep|jules|replit|lovable|bolt\.new|v0\.dev|cline|roo ?code|continue\.dev|blackbox|\[bot\]|bot@|noreply@anthropic\.com'
