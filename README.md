# Systems Lab

Learn the ideas in *Designing Data-Intensive Applications* by running small experiments. Predict what will happen, step through the system, and explain why it behaved that way.

[Open Systems Lab](https://yash-potdukhe.github.io/ddia-learning/)

## Start learning

- **Start with replication and failover.** Book a seat, delay a replication message, and see which writes survive a leadership change.
- **Compare leaderless replication.** In Chapter 6, choose Leaderless quorums, control which replicas reply, then test your reasoning with new cases. Passing the cases adds a separate recall prompt to Review.
- **Pick any of the 14 labs.** The learning path covers storage, distributed systems, data pipelines, and responsible design.
- **Use Review after completing a lab.** The app schedules a recall prompt and adjusts the next review based on your self-rating.

Progress and teach-back notes are saved in your browser profile. Other visitors have their own progress. Anyone using your same browser profile sees the same progress. The local preview has separate progress from the live site.

## Run it locally

With Python 3 installed, run this from the repo root.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://127.0.0.1:8000). The app uses plain HTML, CSS, and JavaScript, so there are no packages to install.

## Edit a lab

| File | What to edit |
| --- | --- |
| [`dist/lessons.js`](dist/lessons.js) | Lab content, predictions, event traces, and review prompts |
| [`dist/app.js`](dist/app.js) | Simulator, concept checks, progress, and review scheduling |
| [`dist/index.html`](dist/index.html) and [`dist/style.css`](dist/style.css) | Page structure and styling |

To add a lab, give it a unique ID and follow the example for `replication` in `lessons.js`. Each lab has two scenario traces. The third event of the original trace reveals the prediction outcome.

## Contribute a change

Start a branch from the latest `main`, then open a pull request to merge your change. Include a short summary and what you checked. See [AGENTS.md](AGENTS.md) for the repository workflow.

## Publish an update

Merging a pull request into `main` deploys `dist/` to GitHub Pages through the [Pages workflow](.github/workflows/pages.yml).
