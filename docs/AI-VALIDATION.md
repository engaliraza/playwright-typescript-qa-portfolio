# Testing AI-generated presentation content

The same prompt can give different slides each time, so a test cannot compare the output with a fixed
text. It has to check what must be true of **every** acceptable answer.

Code: [`framework/ai-quality/evaluate-deck.ts`](../framework/ai-quality/evaluate-deck.ts). Tests:
[`tests/ai-quality/evaluate-deck.spec.ts`](../tests/ai-quality/evaluate-deck.spec.ts). Run them with
`npm run test:ai`.

All replies are synthetic. No AI service is called, so these tests show how the **checks** behave. They
say nothing about the quality of any real model. The evaluator works on these replies only. The demo
application has its own simple generator, which is tested separately.

## Five kinds of checks

| Kind                      | Example                                                   | Trust                                                                | Here                   |
| ------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------- |
| Deterministic, structural | Valid JSON, five slides, every slide has a title          | Exact. A failure is always a defect.                                 | Rejects the deck       |
| Business rule             | Unknown percentages, banned phrases, too much text        | Repeatable and strict. Can reject a deck that a person would accept. | Rejects the deck       |
| Heuristic                 | Wrong language, near-duplicate slides, unexplained number | An estimate. Wrong in both directions now and then.                  | Asks for a closer look |
| Semantic                  | "Is this claim supported by the source?"                  | Needs a language model or embeddings, checked against people.        | Not implemented        |
| Human judgement           | Is it persuasive, appropriate, worth presenting?          | The final word.                                                      | Always needed          |

The evaluator therefore never says "approved". Its verdicts are `rejected` and `needs-human-review`.

## Rubric

| Question                     | Acceptable variation                                         | Failure                                                                    |
| ---------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Is it complete?              | Different order, layouts and titles                          | A required section or title is missing, or the slide count is wrong        |
| Is it usable?                | Short bullet points or full sentences                        | Invalid structure, stray markup, more text than the layout is meant for    |
| Is it true to the source?    | "From 9 to 4 days", "a 4-day setup", or leaving out a figure | A percentage, or an amount of something the source counts, that is unknown |
| Is it on brand?              | Any approved theme, any tone allowed by the guide            | Wrong capitals in the product name, banned phrase, missing closing line    |
| Is it in the right language? | Names and loanwords                                          | Most of the text is in another language (confirmed by a person)            |
| Is it worth presenting?      | Decided by a reviewer                                        | Decided by a reviewer                                                      |

## The cost of being wrong

A check that rejects good decks is as harmful as one that accepts bad ones, because people stop
listening to it. The first version of the figure check compared text literally. It rejected "from 9 to 4
days" although the source says exactly that. A review found it. The check now compares numbers, and the
correct phrasings are kept as tests.

Unknown numbers without a percent sign or a known unit, as in "Phase 2" or "3 things we learned", are
pointed out to the reviewer and do not reject the deck.

Text length is estimated from characters and lines. The limits are conservative, and
[`generated-deck-fit.spec.ts`](../tests/e2e/generated-deck-fit.spec.ts) measures in a real browser that
text at each limit fits.

## Generation failures

Timeouts, unreadable replies and partial replies are tested end to end in
[`generation.spec.ts`](../tests/e2e/generation.spec.ts). In each case the user must be told what
happened, no slides may be added, and trying again must work.

## Known blind spots

These wrong decks pass every automated check. They are kept as tests, so nobody has to take the limits
on trust:

- A correct figure attached to the wrong fact: "setup time rose from 4 days to 9 days".
- An unsupported claim without digits: "nearly every site doubled its output".
- A slide that is tagged as "risks" and talks about lunch.
- A misspelled product name. Only wrong capitals are recognised.

## What a real product would need next

1. **Real samples.** Run each important prompt many times and record how often each rule fails. One
   good answer proves little when the output varies. Agree on an acceptable failure rate per rule, and
   have people label a sample to measure how often the checks reject good decks.
2. **Semantic evaluation** for the blind spots above, for example a second model that compares each
   claim with the source. Measure how often it agrees with human reviewers before relying on it.
3. **A fixed regression set** that runs whenever the prompt, the model or its settings change.
4. **Production signals,** such as how often users delete or rewrite generated slides.
