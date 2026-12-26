Meet every requirement of the spec with the simplest change, and check the result against the spec before you commit.

Tests are kept and run in CI for years, so add few: only for behaviour where a plausible mistake would hurt a user and nothing else would catch it, never for wording, styles, or constants. Fix a bug at its cause, everywhere it occurs, with one test that shows it.
