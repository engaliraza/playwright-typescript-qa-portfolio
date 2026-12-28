import type { Template } from '../shared/contracts.ts';

/** Original sample content. All organisations and figures are fictional. */
export const TEMPLATES: readonly Template[] = [
  {
    id: 'quarterly-review',
    name: 'Quarterly review',
    description: 'Results, lessons and priorities for a leadership update.',
    slides: [
      {
        layout: 'title',
        align: 'left',
        title: 'Quarterly review',
        body: 'Team name and reporting period',
      },
      {
        layout: 'title-content',
        align: 'left',
        title: 'What we delivered',
        body: 'Outcome one and who it helped\nOutcome two and who it helped\nOutcome three and who it helped',
      },
      {
        layout: 'split',
        align: 'left',
        title: 'What we learned',
        body: 'What worked and should continue\nWhat did not work and will change',
      },
      {
        layout: 'title-content',
        align: 'left',
        title: 'Next quarter',
        body: 'Priority, owner and target date\nPriority, owner and target date',
      },
    ],
  },
  {
    id: 'project-kickoff',
    name: 'Project kickoff',
    description: 'Align a new team on the goal, scope and first steps.',
    slides: [
      {
        layout: 'title',
        align: 'center',
        title: 'Project kickoff',
        body: 'Project name and start date',
      },
      {
        layout: 'split',
        align: 'left',
        title: 'Goal and scope',
        body: 'The problem we are solving\nWhat is included\nWhat is not included',
      },
      {
        layout: 'title-content',
        align: 'left',
        title: 'First two weeks',
        body: 'Confirm owners\nAgree the working rhythm\nBook the first review',
      },
    ],
  },
  {
    id: 'customer-story',
    name: 'Customer story',
    description: 'A short narrative: situation, change and result.',
    slides: [
      {
        layout: 'split',
        align: 'left',
        title: 'The situation',
        body: 'Who the customer is\nWhat was slowing them down',
      },
      {
        layout: 'quote',
        align: 'center',
        title: 'Replace this with one sentence in the customer’s own words.',
        body: 'Name, role',
      },
      {
        layout: 'title-content',
        align: 'left',
        title: 'The result',
        body: 'What changed\nHow it was measured',
      },
    ],
  },
];
