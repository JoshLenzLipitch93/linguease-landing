/* HeyCatch analytics (https://heycatch.ai/agents.md, no-build install).
   Loaded as a module in the <head> of every page.

   - Version pinned to the `latest` dist-tag (npm view @heycatch/sdk version).
     Never a version with a "-" in it: those are internal dev builds.
   - The project key is publishable, so it lives here as a literal.
   - site: 'landing' keeps website visits apart from the app's.
   - requestBatching: false because every page is a full page load.
   - Privacy: persistence 'memory' writes nothing to cookies or browser
     storage, and collectIp: false stores no IP address or location. Each
     page load counts as a new anonymous visitor. This keeps the site
     cookie-free, so no consent banner is needed (EU ePrivacy rules).
     Remove both lines only together with a consent banner and a policy
     update. */
import { analytics } from 'https://esm.sh/@heycatch/sdk@0.8.5';

analytics.init({
  projectKey: 'hck_pk_8H0M3YJU3f4M0vGxaemIO8pNY6mVrPU9',
  site: 'landing',
  requestBatching: false,
  persistence: 'memory',
  collectIp: false,
  install: {
    framework: 'web',
    agent: 'claude-code',
  },
});
