# Publish EcoSort on Netlify

A Netlify project can provide a public address ending in `.netlify.app`. Use an account and project you control. The name is subject to availability. Review your plan and usage first. A permanent portfolio link needs an account-owned deployment.

## Windows

1. Extract the entire ZIP and install [Node.js](https://nodejs.org/) 22.12 or later, including npm. Close and reopen any existing terminals.
2. Double-click **Publish-Netlify.bat** in the project folder. It installs the locked Node dependencies, builds EcoSort, runs the JavaScript tests and opens the Netlify sign-in flow. Sign in directly with Netlify. Keep login tokens out of chat, screenshots and Git.
3. Confirm publication. On the first run, choose a **new project** when prompted and select a team you control. Choose an available project name, for example `ecosort-jayanth-kc`. Keep the local .netlify folder if you plan to update the same site. It is excluded from Git.
4. Open the production link in a private window. Check the address, run a guest sample scan, register a test account, upload a single-item photo, sign out and log back in. Check the saved history and then delete the test account. Use the production URL on your résumé after it passes.

## Other systems and continuous deployment

Run the following commands from the folder containing netlify.toml.

```sh
npm ci
npm run build
npm test
npx --yes netlify-cli@27.33.0 login
npx --yes netlify-cli@27.33.0 deploy --prod --no-build --dir docs --functions netlify/functions --open
```

Alternatively, import a trusted Git repository containing these files into Netlify. Use the project root as the base directory. The supplied netlify.toml builds the frontend and publishes docs plus the functions in netlify/functions. Keep deploy access and previews limited to trusted contributors because code deployed under this site can access the site's data. Only publish the GitHub package contents to source control. The complete archive includes private backup ZIPs.

## Accounts and data

The serverless function handles /api/* requests using Node.js and a private Netlify Blobs store. This creates an independent account store. Existing accounts and scans on other hosts stay there. This edition keeps up to eight sessions per account and 2,000 saved scan records. If the limit is reached, export your history and remove old records. The function uses conditional writes to avoid overwriting concurrent changes. Retry an interrupted save after a refresh. A plain folder upload of docs alone leaves the account API out.

The current host and the Windows server use different data stores. Trained browser assets are included and do not need retraining. Database creation and API keys are unnecessary for the Netlify adapter. Inference runs in the browser. Only scan metadata is sent for saved history.

## Verification and troubleshooting

The Netlify API test runs against the official local Blobs emulator. Actual deployment requires a Netlify account. For a live API test, run `python tests/cloud_api.py https://YOUR-OWN-SITE.netlify.app` with the Python requirements installed. The script creates two temporary accounts, checks isolation and removes them.

If sign-in reports an error, open /api/session at the production address. A signed-out browser should receive a JSON object with a null username. An HTML page or 404 indicates a missing function or route. Check the deploy log and use the project root with the supplied configuration. For a name conflict, choose another available name. If you already published this project from another machine, use Netlify CLI link before redeploying to avoid creating a second site.

[Netlify CLI](https://cli.netlify.com/commands/deploy/) · [Functions](https://docs.netlify.com/build/functions/get-started/) · [Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
