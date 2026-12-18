# Test fixtures

Every file in this folder is synthetic: made-up words and data written for the tests, never copied from a book, a deck
or any other real content.
Each fixture is produced by a generator script, and `MANIFEST.json` lists it with that script and a one-line description
of what is synthetic about it.
The content guard (`npm run guard`, first step of `npm run check`) fails when a file here is not declared in
`MANIFEST.json`, or when its generator is not a tracked file.
