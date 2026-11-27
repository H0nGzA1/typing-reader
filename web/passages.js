// Built-in passages: modern work English, each one built around a pattern
// from your english-coach notebook. Add your own here, or use 粘贴文本 / 打开文件.
// Blank line = new paragraph. `note` is shown above the text as the thing to notice.
window.PASSAGES = [
  {
    id: 'questions',
    title: 'Asking Good Questions',
    focus: '疑问句语序',
    note: '注意：疑问词 + 助动词放句首（What are... / Why doesn\'t... / How do I...）',
    text: `Why doesn't the build pass on my machine? What changed since yesterday? How do I reproduce the error without the full dataset? These are the questions I ask before I ask anyone else.

When I do ask a teammate, I try to make the question easy to answer. Instead of "this not work, why?", I write: "Why does the login request fail after the token refresh? Which service should I look at first?"

The same rule applies to an AI agent. What tech stack is this project built with? Where is the retry logic defined? Can you explain why this function is called twice? A clear question saves a long answer.`,
  },
  {
    id: 'instructions',
    title: 'Giving Clear Instructions',
    focus: '动词开头',
    note: '注意：英文指令动词在前，先说做什么，再说对什么（Delete the sheet, 而不是 the sheet delete it）',
    text: `Delete the old config file. Rename the folder to "archive". Add a test for the empty input case. Each instruction starts with a verb, and each one does exactly one thing.

When a task has several steps, list them in order: set up git for this repo, connect it to GitHub, commit the changes, and push them to the main branch. Commas and "and" join the steps, so the reader never wonders where one step ends.

If something must not happen, say it directly: "Do not change the file version. Do not touch the database schema." Short, direct sentences are not rude in English. They are simply clear.`,
  },
  {
    id: 'bug',
    title: 'Describing a Bug',
    focus: '冠词与进行时',
    note: '注意：the / a 的使用，以及 is timing out（不是 is timeout）这类进行时',
    text: `The API is timing out when the request includes more than a hundred items. It started after the last deploy. The error appears in the logs as a gateway timeout, and the client retries three times before it gives up.

I checked the database first. The query takes about two seconds, which is slow but not slow enough to explain the timeout. Then I looked at the network layer and found the problem: the proxy has a limit of five seconds, and the service makes the query twice.

The fix is a small change in the handler. I removed the second query and added a test that sends a large request. The test passes, and the timeout is gone.`,
  },
  {
    id: 'wordclass',
    title: 'A Code Review Note',
    focus: '词性',
    note: '注意：形容词 vs 副词（clear / clearly）、名词 vs 形容词（beauty / beautiful）、develop / development',
    text: `This change looks good overall. The function names are clear, and the module is cleanly separated from the user interface. I like how simply the error handling is written.

Two small points. First, the comment on line forty is not accurate: the cache is cleared daily, not weekly. Second, the development branch still uses the old logging format, so please update it before we merge.

I would also make the README more readable. Explain clearly what the tool does, show one short example, and keep the installation steps simple. Good documentation makes a project feel professional, and a beautiful architecture deserves a beautiful explanation.`,
  },
  {
    id: 'linking',
    title: 'Planning a Feature',
    focus: '断句与连接词',
    note: '注意：不要一逗到底。一句话一个意思，用 and / but / so / because 把句子连起来',
    text: `We need more information before we start. The design is not final, and the API is still changing. So for this week, we will build only the data model and a simple list page.

Line A is mostly about database work. It needs to be split into smaller tasks, because the data structure design is the hardest part. Line B is not our focus right now, so we will leave it for the next sprint.

If the first part goes well, we can add search and filters later. If it does not, we will still have a working page and a clear list of problems. Either way, we will learn something useful.`,
  },
  {
    id: 'prompt',
    title: 'Writing a Prompt for an Agent',
    focus: '综合',
    note: '综合练习：清楚的目标、上下文、限制条件',
    text: `I want to add rate limiting to our public API. The service is written in Python with FastAPI, and it runs behind an Nginx proxy. Right now, a single client can send thousands of requests per minute, and last week this slowed down the whole system.

Please suggest two or three approaches and compare them briefly. For each one, tell me where the limit is enforced, how it handles multiple server instances, and what it costs to maintain. Do not write any code yet.

After I choose an approach, write the implementation in small steps. Add tests for each step, and explain anything that changes the existing behavior. If you are not sure about something, ask me before you continue.`,
  },
]
