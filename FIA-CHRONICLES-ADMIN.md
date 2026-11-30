# FIA-Chronicles: admin guide

FIA-Chronicles is the publication library on the FIA New England website. Admins add and manage publications at **your-site-address/admin**. No coding is needed.

## One-time setup (done once, by whoever manages the website)

1. **Put the site on Netlify.** Sign in at netlify.com with GitHub, choose *Add new site → Import an existing project*, and pick the `Project-Claude` repository on the `main` branch. The settings come from `netlify.toml`, so accept the defaults and deploy.
2. **Turn on sign-in.** In the Netlify site, open *Site configuration → Identity* and click *Enable Identity*.
3. **Keep sign-up private.** Under *Identity → Registration*, set registration to **Invite only**.
4. **Let admins save to GitHub.** Under *Identity → Services*, enable **Git Gateway**.
5. **Invite admins.** On the *Identity* tab, click *Invite users* and enter each admin's email. They get an email with a link to set a password.

## Adding a publication

1. Go to **/admin** and sign in.
2. Open **FIA-Chronicles → Publication library**.
3. Click **Add Publication**. It appears at the top of the list.
4. Fill in:
   - **Title**: for example, *FIA Chronicles, Fall 2026*.
   - **Link name**: a short web-address name, such as `2026-fall-newsletter`. Use lowercase letters, numbers and dashes, and make it unique.
   - **Publication date**, **Category**, and optionally **Event**.
   - **Short description**: one or two sentences.
   - **PDF file**: upload the PDF.
   - **Cover image** (optional): if you leave it empty, the PDF's first page is used.
   - **Search keywords** (optional): extra words people might search for.
5. Click **Publish**. The website updates within a minute or two.

## Replacing or removing a publication

- **Replace:** open the publication, choose a new file under **PDF file**, and click **Publish**.
- **Edit details:** change any field and click **Publish**.
- **Remove:** open the publication list, click the **×** next to the publication, and click **Publish**. The old PDF stays in the *Media* library; delete it there too if you don't want it downloadable.

## Good to know

- **Keep PDFs a sensible size.** Large scanned PDFs (over about 30 MB) open slowly, especially on phones. Export at "web" or "smallest file size" quality where you can.
- **Every link can be shared.** Each publication has its own address, for example `.../fia-chronicles.html?read=2026-fall-newsletter`, and the reader keeps the page number in the address as you turn pages.
- **Every change is a commit.** Each Publish is saved to the GitHub repository, so earlier versions can always be recovered.
