# Research Talent Dashboard

A small Chrome extension demo for reviewing public research signals for AI research candidates from one page.

## What it does

- Takes a highlighted or manually entered candidate name.
- Opens a single dashboard instead of many tabs.
- Fetches public author matches from Semantic Scholar and OpenAlex.
- Shows representative papers where Semantic Scholar returns them.
- Infers likely expertise areas from public topic and concept labels.
- Finds researchers by research area by searching public OpenAlex works and aggregating recurring authors.
- Filters reverse-search results by institution/location text or country code where public affiliation data exists.
- Adds follow-up links for candidates, including LinkedIn people search and Google Scholar search where relevant.
- Restores the last area-search results during the current browser session when moving between Area Search and Candidate Lookup.
- Provides manual review links for Google Scholar, Google Patents, OpenReview, arXiv, DBLP, ACL Anthology, GitHub, and Hugging Face.
- Avoids scraping private pages, storing candidate data, or submitting anything to third-party systems.

## Install locally

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this folder: `research-talent-dashboard`.

## Use

1. Click the extension icon.
2. Open the dashboard directly, or highlight/enter a candidate name first.
3. Choose **Use highlighted text** when you want to populate Candidate Lookup from selected text.
4. Use the dashboard tabs to switch between Candidate Lookup and Area Search.

## Reverse search

Use **Find Researchers by Area** to search for a field such as `mechanistic interpretability`, `natural language processing`, or `AI safety`.

The optional location filter checks public affiliation data. Use country names (`Israel`, `United States`, `United Kingdom`), country codes (`IL`, `US`, `GB`), city names, or institution names. Location is a best-effort institutional signal, not a verified personal location.

## Demo positioning

This is best presented as a recruiter productivity artifact: a lightweight tool that helps verify public research context before outreach, calibration, or hiring-manager conversations. It is intentionally user-triggered and privacy-conscious.
