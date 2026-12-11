import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default {
	...defineCloudflareConfig({}),
	// Must not be `npm run build`: that script runs this build and would recurse
	buildCommand: "next build",
};
