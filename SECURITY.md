# Security Policy

Report vulnerabilities privately using GitHub's Security → Report a vulnerability feature, when enabled. Do not post credentials, user data, tokens, or exploit instructions in public issues.

This is an unofficial, browser-based motorsport game. It requires no production secret in the frontend. Any future server integration must keep private tokens outside source and browser bundles, authenticate requests on the server, and validate user input.

Do not commit `.env` files or private keys. If a credential is exposed, revoke or rotate it; deleting a commit is not sufficient.
