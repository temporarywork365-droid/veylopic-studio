# Security notes

Use private GitHub security reporting where enabled. Avoid posting secrets, prompts or workspace files in public issues.

This release targets one trusted owner per installation. The shared passcode grants access to all workspaces. Sessions are held in process memory until restart. Keep the service on loopback or behind a private HTTPS gateway with access controls and login throttling. Use production mode. Avoid sharing the app with untrusted users.

Provider keys entered through the UI pass through the browser and server. Persisted provider keys use AES-256-GCM. Session-only secrets are lost on restart. Prompts, knowledge documents, tool data and outputs may be stored in plain text in the JSON database. Protect the data directory, .env and backups, including custom directories outside the project. Review any exports before sharing.

Only use trusted provider and tool URLs. Custom and Ollama connections can access local services. Apply outbound firewall restrictions. Network checks and prompt instructions cannot guarantee isolation. Restrict tools, use human approvals and inspect third-party integrations. Do not use real secrets in tests.
