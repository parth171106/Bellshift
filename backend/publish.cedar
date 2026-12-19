// Only the coordinator may publish a verified plan based on the current revision.
permit (
    principal == User::"coordinator",
    action == Action::"publish",
    resource == SchoolDay::"DEMO-2026-12-18"
) when {
    context.verified &&
    context.expectedVersion == context.currentVersion
};

// A family can prepare a text copy of the current verified notice only.
permit (
    principal == User::"reader",
    action == Action::"prepareMessage",
    resource == SchoolDay::"DEMO-2026-12-18"
) when {
    context.verified &&
    context.currentVersion > 0 &&
    context.expectedVersion == context.currentVersion
};
