import { afterAll } from 'vitest';

// ProseMirror reads the selection a moment after it changes: a test file's
// last editors would read it once happy-dom's document is gone, throwing
// outside any test and failing the run.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 50)));
