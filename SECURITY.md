# Security

## Built-in protections

- **No external entities**: a pipeline rejects any input containing `<!DOCTYPE`, `<!ENTITY` or an external `<!ATTLIST … SYSTEM|PUBLIC` declaration, before parsing it.
- **Input size limit**: a pipeline rejects any input above its size limit before processing it. The limit is set in megabytes of UTF-8 and defaults to 50 MB.
- **Run timeout**: a pipeline run can be bounded by a timeout. There is none by default.
- **Sanity scan**: the raw text is scanned for forbidden characters, hyperlinks and embedded executables or archives before any parsing.
- **Engine failures**: an engine that cannot produce a report raises an error.
- **No file system access**: XML is passed as a string. Schemas, Schematron rule sets and stylesheets are compiled into the bundle, so no path supplied by a caller reaches an engine.
- **No dynamic code execution**: no `eval`, no `Function` constructor, no deserialization of untrusted data.

## Responsibilities of the application

This is a library, not a web service. An application that exposes it, for example behind an HTTP endpoint, is responsible for the following.

### Authentication and authorization

The library has no authentication. Authenticate and authorize callers before running a pipeline.

### Rate limiting

A single run can be CPU-intensive. Limit the rate of requests.

### Worker threads on a Node.js server

Schematron validation and XSLT transformations run synchronously and block the event loop, and a timeout cannot interrupt them. On a server, run pipelines in a worker thread or a separate process.

### Output handling

Reports, audit documents and renderings may contain fragments of the input XML. Never insert them into a page as raw HTML without sanitizing them.

### Dependency monitoring

Run `npm run audit:deps` regularly, or in CI, to check production dependencies for known vulnerabilities, in particular:

- `xmllint-wasm`, which bundles libxml2 compiled to WebAssembly;
- `saxonjs-he`, a beta release (3.0.0-beta2).
