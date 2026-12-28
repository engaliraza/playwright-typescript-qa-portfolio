# Security

Deckwright is a demonstration for local use and is not meant to be deployed. It has no
authentication: whoever can reach the server can read and change every workspace. For that reason it
listens on `127.0.0.1` only.

What is in place:

- Workspace names and ids are checked against a strict pattern before they are used in file paths.
- User content is inserted as text and never as HTML. A content security policy blocks inline
  scripts.
- Seeded defects and other test functions are inactive, and cannot be switched on through the server,
  unless it was started with `DECKWRIGHT_TEST_SUPPORT=1`.
- The CI workflow has read-only permissions, uses no secrets, and pins actions to exact commits.
- All names, organisations and figures in the repository are fictional.

Traces, videos and reports contain everything a test typed or received. Here that is only synthetic
data. In a real project, use test accounts, keep artifacts private and for a short time, and never
let a test type a real credential.

To report a problem, please open an issue without sensitive details.
