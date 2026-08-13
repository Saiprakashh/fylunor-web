# fylunor-web

The Fylunor web app, served by GitHub Pages at **fylunor.lyvorianstudio.co.in**.

**This repo is generated. Do not edit it by hand.** The source of truth is
`projects/fylunor/www`; edits made here are erased by the next publish.

To publish a change:

```
node tool/publish-web.mjs --push     # from projects/fylunor
```

`CNAME` and `.nojekyll` are preserved across publishes and matter more than they
look — losing the first drops the site back to a github.io address and breaks the
registered OAuth origin; losing the second lets Jekyll silently drop anything
whose name begins with an underscore.
