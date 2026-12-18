// Only the coordinator may publish a verified plan based on the current revision.
permit (
    principal == User::"coordinator",
    action == Action::"publish",
    resource == SchoolDay::"DEMO-2026-12-18"
) when {
    context.verified &&
    context.expectedVersion == context.currentVersion
};
