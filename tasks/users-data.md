# What a product does with its users' data

Read when a task touches personal data, a call to another server or what is stored on a user's device (#314): the
kinds `personal-data`, `server-call` and `device-storage`. A project with no users has nothing here to act on.

- **A data map for each project.** By default a project with users keeps a data map in its threat model, under the
  heading "Users' data", which the starter kit writes: every kind of personal data the product touches, why, where it
  goes and how long it is kept, a network address and anything stored on a user's device counted; each address the
  product contacts, with its need; and each key or file it stores on a user's device, with its need. The trigger is a
  change that adds, changes or takes out any of these: its builder brings the map up to date in the same pull request,
  and where the project has no map yet, writes it first, from what the product already does. Nothing changes it. It
  does not mean a list of laws or a legal conclusion in the map. Reason: what a product collects and sends out can be
  held only to a need someone wrote down. Held by nothing yet (#1880).
- **Nothing leaves a user's device unasked.** By default the product sends no report, no measurement and no request to
  another company's server without a need the map names, and its fonts, scripts and pictures come from the product's
  own address. The trigger is a change that adds such a call or such a source: its builder names the need on the map,
  or serves the file from the product's own address. Nothing changes it. It does not mean a font, script or picture is
  picked from a list: any one the licences allow, served from the product's own address. Reason: a product that needs
  no other company's server works while that server is down, and hands its users' addresses to no one. Held by
  nothing yet (#1880).
- **Collect nothing by default.** By default the product collects no personal data. The one condition that changes it:
  a need the map names; then what it collects is the least that does the job, is kept no longer than the map says, and
  can be shown to its person and deleted. The trigger is a change that collects or keeps personal data: its builder
  writes the map's line and a test that deleting does delete. It does not mean a consent banner: the design that
  needs none is the better one. Reason: data a product does not hold cannot leak. Held by nothing yet (#1880).
- **On a user's device, only what the product needs.** By default the product stores on a user's device only what it
  needs to do what the user asked, each key or file on the map. The one condition that changes it: anything else is
  stored only once the user has said yes to it, asked first. The trigger is a change that stores something new on the
  device: its builder adds it to the map. It does not mean a question before what the user asked for is saved, such as
  their own setting or progress. Reason: each key kept without a need is one more to leak or go stale on the user's
  device. Held by nothing yet (#1880).
- **The map is told to users.** By default the product tells its users what the map says in a short note in plain
  words, where they find it, kept true like any description (`roles/shared/how-to-work.md`, "No description left
  untrue"). The trigger is a change to the map: its builder changes the note in the same pull request. Nothing changes
  it. It does not mean a legal text. Reason: what a product does with their data is its users' to know, and a note no
  change keeps true misleads them. Held by nothing yet.
- **A product handed to others says what it is built from.** By default the build of each release handed to others
  writes a machine-readable list of the product's parts, and the product shows how to report a weakness (floor rule 9).
  Nothing changes it. It does not mean the list for a build no one but the owner runs. Reason: whoever runs the
  product can see what is in it when a part is found bad, and a weakness they find reaches the project. Held by nothing
  yet (#1880).
- **Where a person can meet a language model in a product, the product says so once.** By default the product says
  it in one line, where a new user sees it, in the product's own look and size, never larger or louder than the text
  around it. The one condition that changes it: where the owner asks for it, the product also says which participant
  or character is a model. The trigger is a change that lets a language model answer a person: its builder adds the
  line. It does not mean a label on each participant or character, nor text that does not fit the product's look.
  Reason: a person is owed knowing that a model may answer them, and a notice that shouts distracts from the product.
  Held by nothing yet.

A leak or loss of users' data is told to the owner at once, as a leaked secret is: floor rule 1. None of this is a
legal conclusion, and none of it has a session refuse a design of the owner's.
