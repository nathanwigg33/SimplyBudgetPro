/**
 * The words for the app tour and every screen's guide. Each step spotlights the first of its
 * `targets` that's on screen (nativeIDs on the real screen); a step with no targets is a centered
 * card. Steps whose part isn't showing (an empty screen, a Basic plan, a phone vs a computer) are
 * skipped, so one list covers every case. `input` says exactly what the person types or picks.
 */
import { APP_NAME } from './brand';
import { GuideId } from './tour';

export type Step = { targets?: string[]; title: string; body: string; input?: string };

export const GUIDES: Record<GuideId, (name: string) => Step[]> = {
  home: (name) => [
    { title: `Welcome${name ? `, ${name}` : ''}! 👋`, body: `Here’s a 30-second tour of ${APP_NAME}. After this, each tab shows you how it works the first time you open it.` },
    { targets: ['tour-left'], title: 'Left to spend', body: 'How much of this month’s budget you have left. It goes down every time you log spending.' },
    { targets: ['tour-perday'], title: 'Safe to spend per day', body: 'What’s left of your everyday budget (like groceries, gas and fun), spread over the days left this month. Bills and savings aren’t counted, so that money stays put.' },
    { targets: ['tour-add'], title: 'Add money in or out', body: 'Tap + whenever you spend something. Switch to “Money in” to log a paycheck or other income.' },
    { targets: ['tour-tab-budget'], title: 'Budget', body: 'Every category with a progress bar, so you can see what’s spent and what’s left.' },
    { targets: ['tour-tab-activity'], title: 'Activity', body: 'Every transaction by day. Search it, filter it, or tap one to change it.' },
    { targets: ['tour-tab-calendar'], title: 'Calendar', body: 'Your bills and paydays on a calendar, with what’s coming up and what’s been paid.' },
    { targets: ['tour-more'], title: 'More', body: 'Activity and every other tab live here: Net worth, Debt, Savings goals, reviews and more. You can choose which tabs show on the bar.' },
    { targets: ['tour-tab-settings', 'tour-settings'], title: 'Settings', body: 'Change your colors, see your plan, back up your budget, turn on reminders, and add the app to your Home Screen.' },
    { title: 'You’re all set! 🎉', body: 'Try it now: log your next purchase as soon as you make it. A couple of minutes a day is all it takes. Tap ? on any screen to see its guide again.' },
  ],

  add: () => [
    { targets: ['g-add-seg'], title: 'Money out or money in', body: 'Leave it on “Money out” for anything you spend. Switch to “Money in” for a paycheck, a refund you got paid, a gift, or any other money coming in.' },
    { targets: ['g-add-amount', 'g-add-keys'], title: 'The amount', body: 'Type the amount with the number pad at the bottom. Use the dot for cents and ⌫ to fix a mistake.', input: 'The total you paid, like 42.18' },
    { targets: ['g-add-desc'], title: 'What was it?', body: 'A short name so you recognize it later. After you’ve used a name once, it pops up as a suggestion and fills in the category for you.', input: 'The store or what it was for, like “Kroger” or “Haircut”' },
    { targets: ['g-add-cat'], title: 'Category', body: 'Pick which budget it counts toward. Swipe sideways to see them all. Your most-used ones come first.', input: 'Tap one, like 🛒 Groceries' },
    { targets: ['g-add-acct'], title: 'Paid with', body: 'Which account the money came out of (or went into). This keeps your account balances right on the Net worth tab.', input: 'Tap the card or account you used' },
    { targets: ['g-add-when'], title: 'When', body: 'Today is picked for you. Tap Yesterday, or use the arrows for an older date.' },
    { targets: ['g-add-save'], title: 'Save it', body: 'Tap here and it’s done. Your budget, Home and Activity update right away.' },
  ],

  budget: () => [
    { targets: ['g-budget-month'], title: 'Pick a month', body: 'Use the arrows to look at a past month or plan the next one. Each month keeps its own spending. When you change a category’s amount, it counts from this month on; past months keep what they had.' },
    { targets: ['g-budget-summary'], title: 'Spent so far', body: 'Everything you’ve spent this month, and what’s left of your budget. The colored bar shows how full each kind of spending is (bills, everyday, savings and so on).' },
    { targets: ['g-budget-filters'], title: 'Filter by kind', body: 'Tap a kind to see just those categories, like only your fixed bills or only everyday spending. Tap All to see everything.' },
    {
      targets: ['g-budget-row-income', 'g-budget-row-fixed', 'g-budget-row-variable', 'g-budget-row-savings'],
      title: 'Each category',
      body: 'The bar fills up as you spend. It turns orange when you’re close and red when you go over. Tap a category to change its amount, name, kind or icon.',
      input: 'Tap it, then type how much you plan to spend on it each month',
    },
    { targets: ['g-budget-add'], title: 'Add a category', body: 'Need something that isn’t here, like Coffee or Kids’ sports? Add it here.', input: 'A name, a monthly amount, the kind (fixed bill, everyday, savings…) and an icon' },
  ],

  activity: () => [
    { targets: ['g-act-search'], title: 'Search', body: 'Type a store, a category or an amount to find any transaction. Searching looks through all time, not just this month.' },
    { targets: ['g-act-filters'], title: 'Filters', body: 'Narrow it down by category, account, money in or out, amount, or a date range. Active filters show as pills you can tap to remove.' },
    { targets: ['g-act-month'], title: 'Change the month', body: 'Use the arrows to look at another month.' },
    { targets: ['g-act-totals'], title: 'Totals', body: 'How many transactions are showing, and how much went out and came in. It updates as you search and filter.' },
    { targets: ['g-act-row'], title: 'Each transaction', body: 'Grouped by day with the day’s total on the right. 🔁 means it came from a recurring bill or paycheck. Tap any transaction to fix it or delete it.' },
  ],

  calendar: () => [
    { targets: ['g-cal-glance'], title: 'This month at a glance', body: 'Three bars: bills paid so far, income received, and everyday spending compared to your budget. The marker shows how far into the month you are, so you can tell if you’re ahead of pace.' },
    { targets: ['g-cal-balance'], title: 'Your bank balance', body: 'What your account has now and its lowest point this month after upcoming bills. Tap “switch” to see a different account.' },
    { targets: ['g-cal-streak'], title: 'No-spend streak', body: 'Days in a row with no everyday spending. Bills don’t count against it.' },
    { targets: ['g-cal-toggle'], title: 'Month or week', body: 'Month shows the whole calendar. Week shows each day as a simple row with its totals; tap a day to see everything on it.' },
    { targets: ['g-cal-filters'], title: 'What to show', body: 'Show everything, or only bills, income, spending or goals on the calendar.' },
    { targets: ['g-cal-grid', 'g-cal-week'], title: 'The calendar', body: 'Green + is money in, red − is money out. Faded days are still coming up. An orange flag means a bill needs you to confirm it. Swipe sideways to change months.' },
    { targets: ['g-cal-day'], title: 'The day you picked', body: 'Tap any day on the calendar and everything on it shows here: what you spent, bills, paychecks and what’s coming. You can add a transaction for that day too.' },
  ],

  worth: () => [
    { targets: ['g-worth-net'], title: 'Net worth', body: 'Everything you own minus everything you owe. It updates whenever you change a balance.' },
    { targets: ['g-worth-split'], title: 'Own vs owe', body: 'The two totals that make up your net worth.' },
    { targets: ['g-worth-empty'], title: 'Start here', body: 'Add what you own first, then what you owe. You only type each balance once; budget accounts keep themselves up to date as you log spending.', input: 'Own: checking, savings, investments, 401(k), home, car. Owe: credit cards, car loan, student loans, mortgage' },
    { targets: ['g-worth-chart'], title: 'Over time', body: 'Your net worth month by month, so you can watch it grow.' },
    { targets: ['g-worth-actions'], title: 'Pay a card, pay a loan, move money', body: 'Use these when money moves between your own accounts, like paying your credit card from checking. They update both balances and don’t count as spending.' },
    { targets: ['g-worth-nudge'], title: 'Missing balances', body: 'These budget accounts don’t have a balance yet. Tap one and type what it has today.', input: 'The current balance from your bank app' },
    { targets: ['g-worth-use'], title: 'Money you can actually use', body: 'Splits what you own into money you can spend now, money you could get in a few days (investments), and money that’s locked up (retirement, home, car).' },
    { targets: ['g-worth-own'], title: 'What you own', body: 'Every account and asset by type. Tap one to update its value; use ＋ Add for something new.', input: 'Update investments, 401(k), home or car values from your statements now and then' },
    { targets: ['g-worth-owe'], title: 'What you owe', body: 'Your cards and loans. Tap one to update its balance, interest rate or payment.' },
  ],

  debt: () => [
    { targets: ['g-debt-summary'], title: 'You owe', body: 'Your total debt, the month you’ll be debt-free if you keep paying, and how much you’ve paid off since you started.' },
    { targets: ['g-debt-add'], title: 'Add a debt', body: 'Add each credit card or loan you’re paying off.', input: 'Name, how much you owe, the interest rate (APR) and your monthly payment' },
    { targets: ['g-debt-empty'], title: 'Start your payoff plan', body: 'Add your first card or loan and you’ll see when it’ll be paid off.' },
    { targets: ['g-debt-nudge'], title: 'Finish the details', body: 'Some debts are missing an APR or minimum payment. Add them so your payoff dates are exact.' },
    { targets: ['g-debt-list'], title: 'Your debts, in payoff order', body: 'Each bar shows how much is paid off and when it’ll be gone. 🎯 Focus is the one to throw extra money at. 🔁 Auto means its payment logs itself. Tap one to see details or update the balance.' },
    { targets: ['g-debt-plan'], title: 'Your plan', body: 'Pick Snowball (smallest balance first, quick wins) or Avalanche (highest interest first, saves the most), and see how much sooner you’re done if you pay a little extra each month.', input: 'Your strategy and any extra amount you can add each month' },
  ],

  retirement: () => [
    { targets: ['g-ret-empty'], title: 'Add your accounts', body: 'Add each 401(k), IRA or HSA. They count toward your net worth.', input: 'Account type, name and today’s balance from your statement' },
    { targets: ['g-ret-add'], title: 'Add an account', body: 'Use this for each retirement account you have: 401(k), IRA, Roth IRA or HSA.' },
    { targets: ['g-ret-total'], title: 'Saved for retirement', body: 'All your retirement accounts added up, and how much goes in each month.' },
    { targets: ['g-ret-plan'], title: 'Your estimate', body: 'Fill these in to see about how much you could have when you retire.', input: 'Your age, the age you want to retire, and a yearly growth rate (7% is a common guess)' },
    { targets: ['g-ret-proj'], title: 'What you could have', body: 'An estimate if you keep putting in the same amount. Real returns go up and down, so treat it as a rough guide.' },
    { targets: ['g-ret-year'], title: 'This year', body: 'What you and your employer have put in since January 1, and how close you are to the full employer match.' },
    { targets: ['g-ret-limits'], title: 'IRS limits', body: 'How much room is left under this year’s contribution limits.' },
    { targets: ['g-ret-contrib'], title: 'Automatic contributions', body: 'Set up what comes out of each paycheck and it adds itself every payday.', input: 'How much you put in each paycheck and any employer match' },
    { targets: ['g-ret-accounts'], title: 'Update balances', body: 'Investment gains aren’t tracked automatically. Tap an account now and then to type the balance from your statement.' },
  ],

  goals: () => [
    { targets: ['g-goals-empty'], title: 'Save for something', body: 'An emergency fund, a trip, a car, Christmas. Set an amount and a date and you’ll see how much to put away each month.' },
    { targets: ['g-goals-add'], title: 'New goal', body: 'Tap here to add a goal.', input: 'A name and icon, the amount, an optional date, where the money is kept, and an optional automatic amount each payday or month' },
    { targets: ['g-goals-total'], title: 'All your goals', body: 'How much you’ve saved toward all your goals together.' },
    { targets: ['g-goals-grid'], title: 'Each goal', body: 'Shows what you’ve saved and how much more to put away. Tap a goal to add money, move money out, or change it.' },
  ],

  recurring: () => [
    { targets: ['g-rec-due'], title: 'Waiting for you', body: 'Bills and paychecks set to “ask me first” show up here on their day. Check the amount and confirm it.' },
    { targets: ['g-rec-sum'], title: 'Each month', body: 'What comes in and goes out every month from everything set up below.' },
    { targets: ['g-rec-ins'], title: 'Paychecks & money in', body: 'Your regular income. Tap one to change the amount, schedule or account.' },
    { targets: ['g-rec-addin'], title: 'Add a paycheck', body: 'Add each regular paycheck, including side jobs.', input: 'Name, take-home amount, how often (weekly, every 2 weeks, twice a month, monthly), the date, and which account it goes into' },
    { targets: ['g-rec-outs'], title: 'Bills & money out', body: 'Rent, utilities, subscriptions and loan payments. Tap one to edit, pause or delete it.' },
    { targets: ['g-rec-addout'], title: 'Add a bill', body: 'Add anything you pay on a schedule.', input: 'Name, amount, budget category, how often, the due date, and which account pays it' },
    { targets: ['g-rec-foot'], title: '⚡ Auto vs ✋ Ask first', body: 'Auto items log themselves on their day. Ask-first items wait for you to check the amount, which is good for bills that change, like electric.' },
  ],

  review: () => [
    { targets: ['g-rev-month'], title: 'Pick a month', body: 'Use the arrows to look back at any month. The current month says “In progress” until it’s over.' },
    { targets: ['g-rev-summary'], title: 'What you kept', body: 'Money in minus money out. Green means you kept money; red means you spent more than came in.' },
    { targets: ['g-rev-stats'], title: 'Quick stats', body: 'How your net worth and debt changed this month, and how much you saved.' },
    { targets: ['g-sec-spending'], title: 'Spending', body: 'Where your money went, category by category, and how many categories stayed on budget.' },
    { targets: ['g-sec-savings-net-worth'], title: 'Savings & net worth', body: 'What you put toward savings and goals, and how your net worth moved.' },
    { targets: ['g-sec-debt'], title: 'Debt', body: 'How much you paid down this month.' },
    { targets: ['g-sec-highlights'], title: 'Highlights', body: 'Your top places, biggest purchases and other things worth knowing about the month.' },
  ],

  year: () => [
    { targets: ['g-year-row'], title: 'Pick a year', body: 'Use the arrows to see another year.' },
    { targets: ['g-year-stats'], title: 'The year in three numbers', body: 'How much your net worth changed, your best month, and your average spending per month.' },
    { targets: ['g-sec-money-in-vs-out'], title: 'Money in vs out', body: 'Each month’s income and spending side by side. Tap a month to see its numbers.' },
    { targets: ['g-sec-month-by-month'], title: 'Month by month', body: 'A table of every month’s in, out and left over.' },
    { targets: ['g-sec-net-worth'], title: 'Net worth', body: 'How your net worth moved through the year.' },
    { targets: ['g-sec-where-the-money-went'], title: 'Where the money went', body: 'The year’s spending split into bills, everyday spending, savings, giving and debt.' },
    { targets: ['g-sec-budget-by-month'], title: 'Budget by month', body: 'Which months you stayed on budget and which you went over.' },
    { targets: ['g-sec-categories-by-month'], title: 'Categories by month', body: 'Every category for every month. Swipe sideways to see the whole year.' },
  ],
};
