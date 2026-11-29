---
name: anti-slop
description: Review code changes for unnecessary comments, overengineering, premature abstractions, duplicated logic and unrelated modifications.
---

# Anti-Slop Review

## Workflow

1. Inspect staged and unstaged Git changes.
2. Compare changes against the original task.
3. Examine existing implementations of similar functionality.
4. Identify unnecessary complexity.
5. Identify redundant comments and PHPDoc.
6. Identify existing functionality that could be reused.
7. Recommend the simplest correct implementation.

## Review Criteria

For every new abstraction, determine:

- Does it solve an actual current requirement?
- Does it follow existing architecture?
- Can existing functionality solve the same problem?
- Is the additional complexity justified?

For every new comment, determine:

- Does it provide information that the code cannot express clearly?
- Is it required for static analysis or framework behaviour?
- Would removing it reduce understanding?

## Restrictions

- Review only changes related to the current task.
- Preserve meaningful documentation.
- Do not sacrifice correctness or security for fewer lines of code.
- Do not invent problems.
- Do not modify files without approval.

## Output

Report each finding with its file, line, explanation and simpler alternative.

If no issues are found, report that explicitly.