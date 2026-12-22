# Memory Lab

A small static website with a timed memory test. Plain HTML, CSS and JavaScript: no build step, accounts, cookies, tracking or outside requests.

**If you're going to take the test, don't open `data/`.** It holds the test items. They are encoded so nobody reads them by accident, but anyone can decode them.

## What is where

| Path | What it is |
|---|---|
| `index.html`, `style.css` | The home page, and the style for every page |
| `baseline/` | The test. `core.js` has timing, draws and scoring; `app.js` has the screens; the `demo-` files hold the dummy items |
| `data/` | The words, names and face pictures (encoded) |
| `tests/run.js` | Automated tests |
| `tools/` | Scripts that make the files in `data/` |

## Try it on your computer

You need [Python](https://www.python.org/). In a terminal, in this folder:

    python -m http.server 8000

Then open <http://localhost:8000/baseline/?demo=1>. **Demo mode** uses dummy items and short timers, and saves separately. Use it for every check: opening the test without `?demo=1` and pressing Start uses up a real attempt.

To run the automated tests you need [Node.js](https://nodejs.org/):

    node tests/run.js

They print only pass or fail, never test items. Keep it that way.

## Taking the test

1. Open the site on a laptop, choose the baseline test, and allow about 25 minutes.
2. Download the JSON file at the end, and don't open it yet: it contains the words. "Copy summary" is safe to share.
3. Come back **in the same browser** the next day. The last step opens 20 hours after the ordered list ends and is marked late after 28 hours. Do it before the first training session.
4. Download the JSON again. About 40 days later, open `baseline/?mode=retest` in the same browser, or choose that file there.

## Rules of the test (protocol 1.1)

Timings are in the instructions on the page and in `TIMES` and `PACES` in `baseline/core.js`. **Don't change timing or scoring between someone's baseline and retest.** If you change them for a new group, change `PROTOCOL_VERSION` too; the retest only compares attempts from the same version.

- Before the baseline, the person picks a pace: standard (12 s per face, 5 s per word, 10 s per ordered word), faster (8, 3, 6) or fastest (5, 2, 4). The retest always uses the baseline's pace.
- Next moves on from an item early, and there is no way back. Results show the total study time and how many items were cut short, because less study time usually means a lower score: compare them between baseline and retest.
- The pace doesn't change the typing limits, the arithmetic, the 15 minutes before the faces return or the next-day step.
- Version 1.1 added the pace, the Next button, the time left and realistic faces. Attempts under 1.0 keep their numbers and count as started, but the retest can't use them as its baseline.
- Capitals, extra spaces, punctuation around a word and list numbers don't matter.
- If the right answer has 5 or more letters, one changed, added or missing letter is accepted, unless what was typed is another item in the pool. Two swapped letters count as two mistakes.
- Duplicates count once. Wrong extra words are counted but take nothing off.
- The ordered list is scored by exact position, and also by words recalled in any position.
- Percent change is `(retest − baseline) ÷ baseline`. It shows "n/a" if the baseline was 0 or a step wasn't done.
- Attempt 1 is the official baseline. If it was abandoned, the retest compares with the first finished attempt and says so.
- An attempt is abandoned if the person quits, or if the page was closed or asleep from before the faces came back until the test's time ran out.
- Starting a new attempt closes any next-day step still waiting.
- The retest never reuses items from the baseline it is compared with. It avoids items from other attempts while enough new ones are left.

Demo times: 1 second per item (less at the faster paces), 5 seconds of arithmetic, up to 90 seconds per typing step, at least 80 seconds before the faces return, and 5 seconds in place of the 20 hours (late after 2 minutes).

## What this test can't prevent

This is a public page that runs entirely in the browser. Someone who wants to cheat can:

- read the items or the saved progress with developer tools, or decode `data/`;
- clear the browser's data, which erases earlier attempts and restarts the count at 1;
- change the computer's clock, or edit the JSON file;
- write words down, photograph the screen, or get help.

Leaving the page is logged, but not everything can be seen (a second device, for example). The scores are only as honest as the person. They describe this one test, and are not a medical or psychological assessment.

## Changing the word or name pool

Do this only between groups, never between someone's baseline and retest. The person who edits the pools can't be a test subject.

1. Make a plain list, one item per line: at least 300 words (4 to 9 letters, common concrete nouns, no plurals, near-synonyms or sound-alikes) or 40 names. Start each name's line with `f` or `m` and a space: a woman's name only goes with a woman's face, and a man's with a man's.
2. Run `node tools/pool.js words my-words.txt` or `node tools/pool.js names my-names.txt`. It checks the list and writes the file in `data/`.
3. Delete the plain list, and run the tests.

## The faces

The people in the pictures are not real. They were made with the image model Qwen-Image 2.1 Turbo, whose [licence](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/main/LICENSE) is for non-commercial use: check it before using the site or the pictures for anything else. Each attempt shows 5 women and 5 men.

`tools/make_faces.py` makes a new set. It needs ComfyUI and a graphics card; the steps are at the top of the file. Someone who won't take the test must look at every picture before it goes in. If you make a new set, raise `PROTOCOL_VERSION`.

## Putting it online

The site is served by GitHub Pages from the `main` branch, root folder: **Settings → Pages → Deploy from a branch → `main` / `(root)`**. Every push to `main` updates the live site in a minute or two. All links are relative, so it works at any address. The pages ask search engines not to list them, but anyone with the link can open them.

Keep names, emails and other personal details out of the pages and the commits. GitHub gives you a private commit address under **Settings → Emails**.

## Handing it over to a club organization

1. Create the organization on GitHub (**+ → New organization**; the free plan is enough) and add the next maintainers as owners.
2. In this repository: **Settings → General → Danger Zone → Transfer ownership**, and choose the organization.
3. Check **Settings → Pages** in the new place, and turn it on again if it is off.
4. Decide on the address. The site now uses a custom one: it is in the `CNAME` file and under **Settings → Pages → Custom domain**, and it depends on a DNS record held by the domain's owner.
   - **To keep it,** the domain's owner must change that DNS record (type CNAME) to point to `<organization>.github.io`. Then check that the custom domain is still set in **Settings → Pages**, and that **Enforce HTTPS** is on.
   - **To drop it,** remove the custom domain in **Settings → Pages** and check that the `CNAME` file is gone. The address becomes `https://<organization>.github.io/<repo>/`. The domain's owner should then delete the DNS record.
5. **Saved progress doesn't move to a new address.** Before any transfer, everyone should finish their next-day step and download their JSON file. If the address changes, they use that file for the retest.
6. If you add other pages, put each in its own folder and link it from `index.html`.
