# Krishan Sir Online Learning Portal (KSOL)

**Project owner:** Krishan Kumar  
**Project:** Krishan Sir Online Learning Portal  
**Website:** https://krishansir.online

## Project overview

Krishan Sir Online is an independently directed educational learning platform. Its current user interface, page layouts, visual system and learning workflows are KSOL-specific and have been developed and iterated for this project. The current product does not use the Google AI Studio starter interface or its demo branding.

Development is self-led, with AI-assisted coding and engineering support. This description is intended to be transparent about the development process; it does not claim that every line of code was manually authored without assistance.

## Technology and platform architecture

- **Frontend:** React, TypeScript and Vite
- **Backend, authentication and learner/test data:** Supabase
- **Code, version control and deployment workflow:** GitHub
- **Website hosting:** GitHub Pages
- **Domain and DNS management:** Cloudflare
- **File storage:** Supabase currently serves originals. [Private Google Drive](docs/KSOL-DRIVE-FILES.md) uses a dedicated files login for verified copies. Encrypted backups keep their own login.

## Local development

**Prerequisites:** Node.js and npm

1. Clone this repository.
2. Install dependencies:

   `npm install`

3. Configure the environment variables required by the current application and Supabase integration. Do not commit secrets or private keys.
4. Start the local development server:

   `npm run dev`

5. Create a production build:

   `npm run build`

6. Run the TypeScript validation:

   `npm run lint`

## Project design standard

All new and modified public learning pages must follow the [KSOL Compact Page Design Standard](docs/KSOL-COMPACT-PAGE-DESIGN.md). Reuse shared page components and layout utilities where applicable.

## Intellectual property and third-party components

Project-specific source code, original written content, design work and original media are maintained as part of the KSOL project, subject to applicable law and the rights of any third-party components, assets, fonts, libraries or services used. Open-source dependencies remain subject to their respective licenses. Repository history is retained as development evidence.

This README is a project description, not a legal ownership certificate or a substitute for a component-by-component rights and license audit.
