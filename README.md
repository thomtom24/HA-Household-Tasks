# HA Household Tasks

A custom Home Assistant integration for tracking recurring household tasks, maintenance and reminders using schedules, calendars and entity conditions.

**Release status:** Early release (pre-1.0). Automated Python and JavaScript regression tests, HACS/hassfest validation and real Home Assistant Core runtime tests are in place. Compatibility outside the tested scenarios and versions is not guaranteed. Test in your own installation before relying on it. Do not use this integration as your only reminder for safety-critical, legal or essential maintenance tasks.

[Latest release](https://github.com/thomtom24/HA-Household-Tasks/releases/latest) · [Installation and upgrade guide](docs/installation.md) · [Report an issue](https://github.com/thomtom24/HA-Household-Tasks/issues)

## What can I use it for?

- **Change bedding:** repeat a task a set number of days after it was last completed.
- **Put the bins out:** open a task the day before a matching collection event in your calendar.
- **Refill a reservoir:** open a task when an existing level sensor drops below a chosen threshold.

Create each task in the Home Assistant interface, then use one dashboard card to see what needs doing. Home Assistant automations can also use the integration's sensors and completion actions.

## Features

- Create and edit individual tasks through the Home Assistant integration interface.
- Open tasks on recurring schedules, calendar events, dates from entities, numeric thresholds or entity states.
- Complete tasks manually, automatically or using a combination of both.
- Organise tasks by category and Home Assistant area.
- View open, overdue and upcoming tasks using the bundled dashboard card.
- Choose the default time ranges for Upcoming and History independently.
- Complete eligible scheduled tasks early.
- Review recent activity, including the account display name for manual and early completions when available.
- Retain task history across Home Assistant restarts.
- See detailed diagnostic warnings even for closed tasks without a scheduled due date.
- Use aggregate task sensors in automations and announcements.

## Dashboard previews

*AI-generated illustrative examples using fictional tasks and user names. These are mockups based on the dashboard, not exact screenshots of the current release.*

| Open tasks | Task history |
| --- | --- |
| ![Illustrative open tasks card](docs/household_tasks_open_card.png) | ![Illustrative task history card](docs/household_tasks_history_card.png) |

## Quick start

**Requirements:** Home Assistant 2025.12.0 or later and an administrator account for setup.

<!-- ha-marketplace:exclude-start -->
### Install the integration

[Open Household Tasks in your Home Assistant](https://my.home-assistant.io/redirect/hacs_repository/?owner=thomtom24&repository=HA-Household-Tasks&category=integration)

This link opens Marketplace on Home Assistant 2026.11 or later, or HACS on earlier supported versions. If the repository is not in the catalogue, the link can help you add it.

**Home Assistant 2026.11 or later — built-in Marketplace**

1. Open **Settings → Marketplace** and search for **Household Tasks**.
2. If the repository is not listed, choose **Add from link**, enter `https://github.com/thomtom24/HA-Household-Tasks` and follow the prompts to add it. Connect GitHub if requested.
3. Open the repository, select **Install** and confirm. Restart Home Assistant if prompted.

**Home Assistant 2025.12–2026.10 — HACS**

1. Open HACS and search for **Household Tasks**.
2. Only if the repository is not listed, open **Custom repositories** from the three-dot menu and add `https://github.com/thomtom24/HA-Household-Tasks` as an **Integration**.
3. Open the repository and download the latest stable release.
4. Restart Home Assistant after the download completes.

See the [installation guide](docs/installation.md) for detailed instructions for both methods.
<!-- ha-marketplace:exclude-end -->

### Create your first task

If installation opens the setup wizard, continue there. Otherwise go to **Settings → Devices & services → Add integration**, search for **Household Tasks**, and follow the wizard. For example, create a task called Change bedding, select **Time since last completion**, enter 7 days, choose a first due date, and select **Manual completion**.

Each task is a separate configuration entry. Repeat the Add integration process for additional tasks; edit existing tasks through their integration options. From v0.8.2, Household Tasks is classified as a service and should appear in the main Integrations list. In v0.8.1 and earlier helper-classified versions, it may instead be accessed through Helpers or the installed repository page.

### Add the dashboard card

In **Settings → Dashboards → three-dot menu → Resources**, register the following URL as a **JavaScript module** (once only):

```text
/household_tasks/household-tasks-card.js
```

Refresh the Home Assistant interface. Edit a dashboard, add a card and search for **Household Tasks**. If it is not listed, select **Manual** and paste:

```yaml
type: custom:household-tasks-card
title: Household Tasks
```

The card automatically discovers task status sensors. You do not need to list task entities manually.

For step-by-step instructions, an example task, YAML resource setup, upgrade/rollback guidance and troubleshooting, see the [installation and upgrade guide](docs/installation.md).


### Fixed scheduling improvements (0.9.0 beta.2)

- Weekly: repeat every 1–120 weeks on the selected weekday. For intervals
  greater than one week, supply a first occurrence date matching that weekday.
  This date sets the phase; the task never opens before it, and a new task
  does not inherit missed dates before creation. One-week schedules retain
  their original behaviour and ignore the first occurrence field.
- Monthly schedule (weekday): choose the first, second, third, fourth or last
  occurrence of a weekday each month. The existing monthly day-of-month option
  remains unchanged.
- Both new schedules use local calendar dates, support early completion, and
  retain a fixed cadence after late completion. Editing a task retains its
  history and recalculates future occurrences.
- The progress card shows the previous nominal scheduled boundary to the due
  date, including variable-length monthly weekday cycles.

### Maintenance cycle progress card (0.9.0 beta)

The optional **Household Tasks Progress** card displays the proportion of each
maintenance cycle that has elapsed, with remaining days or usage units. It
does not change the scheduler or reset counters.

Register an additional JavaScript module resource:
`/household_tasks/household-tasks-progress-card.js`, then refresh the frontend
and add **Household Tasks Progress** through the dashboard card picker, or use:

```yaml
type: custom:household-tasks-progress-card
title: Household maintenance cycles
show_open: true
sort: progress
```

All discoverable tasks with a known cycle are shown by default. Select task
status sensors with the visual editor or optional `entities` list. Sort by
`progress` (open tasks first, then greatest percentage elapsed) or `name`.
Set `show_open: false` to hide open tasks. Bars are green below 60%, amber at
60–79%, and red at 80% or above or when the task is open. Bars fill toward
100%; overdue tasks remain full. Days follow the Home Assistant local date,
not elapsed 24-hour periods.

For fixed weekly, monthly and yearly schedules, the interval starts at the
previous nominal scheduled date, not the actual completion date. For
completion-relative schedules it starts one configured interval before the
due date (including the initial manually chosen due date). The card omits
calendar, date-entity, state and numeric tasks without an explicit usage source
because their next cycle length cannot be inferred.

Optional usage-based progress (YAML only):

```yaml
type: custom:household-tasks-progress-card
usage:
  - task: sensor.clean_dishwasher_filter_status
    entity: sensor.dishwasher_cycles_since_clean
    target: 30
    unit: cycles
```

Replace these example entity IDs with your own. The usage sensor must report
non-negative usage **since maintenance**, not lifetime usage; maintain this
using a template, counter, utility meter or automation. Configure the same
numeric threshold in the actual Household Tasks task to open it. The card is
read-only and does not reset the usage sensor on task completion. An
unavailable or invalid usage reading is shown as unavailable, not as zero.
Remove only the new card/resource to stop using it; existing cards continue
to work. Back up Home Assistant before testing a prerelease.

### Dashboard options

| Setting | Values | Default |
| --- | --- | --- |
| `title` | Card heading | Household Tasks |
| `upcoming_range` | `"7"`, `"14"`, `"month"`, `"all"` | `"all"` |
| `history_range` | `"7"`, `"14"`, `"30"`, `"90"`, `"all"` | `"30"` |

Use the visual card editor where supported, or set options in YAML:

```yaml
type: custom:household-tasks-card
title: Household Tasks
upcoming_range: "14"
history_range: "30"
```

- **Open:** outstanding tasks, including due/overdue information and completion buttons where allowed.
- **Upcoming:** closed tasks with a known future due date; sensor-triggered tasks may not have one. The time range is a forward-looking filter, not a change to task schedules.
- **History:** available activity across configured tasks, newest first, filtered by local calendar days or all available history (up to 20 exposed events per task). Manual and early completions include the recorded HA account display name when available. Older records and actions without an identifiable user show “No user recorded”.
- **Warnings:** affected task names and diagnostic messages appear on every tab, including for closed tasks.

The two dropdowns override their respective configured defaults temporarily and independently. Calendar dates use Home Assistant's configured time zone. The card uses existing stored task history, not a new history database.

If upgrading from an old card installed at `/local/household-tasks-card.js`, remove the old resource registration and register the bundled URL instead. See the [upgrade instructions](docs/installation.md#updating-an-existing-installation).

### Compatibility

Minimum Home Assistant version: **2025.12.0**. Automated Python regression tests use 2025.12.0. The separate [runtime compatibility workflow](docs/runtime-testing.md) targets 2025.12.0 and 2026.11.3 using official Home Assistant Container images. Both runtime versions passed for the dashboard improvements in PR #50. Consult the CI results for the commit or release you are installing; this is not a guarantee for every version or calendar provider.

## Configuring tasks

Each task has an internal name, friendly name, category and optional Home Assistant area. Choose an opening trigger and a closing condition using the configuration wizard.

### Opening triggers

| Trigger | Description |
| --- | --- |
| Time since last completion | Opens after a specified number of calendar days since completion. An optional first due date sets the initial occurrence. |
| Weekly schedule | Opens on the chosen weekday. |
| Monthly schedule | Opens on the chosen day of each month. |
| Yearly schedule | Opens on the chosen month and day, with a configurable repeat interval in years. |
| Calendar event | Opens a specified number of days before a matching calendar event. |
| Date from an entity | Opens a specified number of days before a date provided by an entity. |
| Numeric sensor threshold | Opens when a numeric reading meets the configured comparison. |
| Entity state | Opens when an entity reaches the specified state. |

Numeric opening comparisons support below, below or equal, above, above or equal, and equal, including decimal thresholds.

Fixed weekly, monthly and yearly schedules become due at midnight in Home Assistant's local timezone. Monthly and yearly dates beyond the end of the month are clamped to its last day (including 29 February in non-leap years). Fixed schedules retain their calendar alignment after late completion.

Completion-relative tasks recur from the actual completion date. For example, completing a seven-day task on Tuesday evening makes it due the following Tuesday at midnight. The first due date is optional and applies before the first completion.

### Editing existing tasks

Editing a task's opening rule recalculates its schedule without deleting completion history or changing its entity ID. Cosmetic edits and equivalent opening settings leave the current occurrence unchanged. Changed fixed weekly, monthly and yearly schedules start from the date of the edit; completion-relative schedules continue to use the last actual completion.

An outstanding task retains its original opening timestamp and due date. When the new opening rule becomes active, the existing task is associated with that occurrence rather than opening a duplicate. If the new rule is not active yet, the outstanding task remains open until completed or its applicable closing rule is met. An opening-rule edit does not itself automatically complete an outstanding task during that evaluation; subsequent evaluations apply the configured closing rules. A closing-only edit applies its new closing condition without resetting the opening rule.

Home Assistant entity-registry renames are treated as the same source rather than a newly configured trigger. A closed task may open again after a genuine opening-rule change if the new condition is already met.

### Closing conditions

- Manual completion.
- An entity reaches a specified state.
- A numeric entity meets a closing threshold (below, above or equal).
- A matched calendar event ends (calendar tasks only).
- The opening trigger is no longer true (numeric or state-triggered tasks only).
- Manual completion combined with any applicable automatic closing condition.

An open calendar task remains tied to its original occurrence until its configured closing condition is satisfied. The event ending only completes a task configured for calendar-end completion. If another matching event becomes due while a task is still open, the original occurrence is retained; after completion, the scheduler can open the next eligible occurrence. Individual missed occurrences are not queued.

### Calendar example

To track multiple collection types in a single calendar, create separate tasks using the same calendar entity and different **Calendar event text filter (optional)** values, such as Rubbish Collection, Recycling Collection and Food Recycling.

Matching is case-insensitive and checks whether the event title contains the configured text. Set **Days before calendar event** to 1 to open the task at midnight on the preceding day. Event-end completion uses the actual event end time.

Calendar reminders support offsets from 0 to 365 days. The scheduler searches at least 90 calendar days ahead, extending the search as necessary to cover the configured offset plus 30 days of upcoming reminders. Responses are cached for five minutes and shared across tasks using the same calendar. Each task retains its own search window. Calendar providers must support retrieval across the requested date range; provider-specific limitations may still affect long-offset reminders.

### Calendar provider outages

Calendar responses are normally trusted for five minutes. If the calendar entity or service becomes unavailable, a request fails, or the returned data is malformed, calendar-triggered opening and calendar-end automatic completion pause until a successful refresh. A valid empty calendar response is distinct from an invalid response.

A recent cached response with adequate date coverage may still supply upcoming due dates for display, but is not used for automatic calendar transitions after a failure. Cached responses expire after 30 minutes; calendar entity updates may invalidate them sooner. Outstanding tasks retain their original due date and occurrence history. Manual completion and independent entity-based closing rules remain available.

Failed retrievals are shared across tasks using the same calendar. Retries back off by 1, 2, 4, 8 and then up to 15 minutes. Individual calendar service calls have a 15-second timeout. Successful retrieval clears the warning and resumes normal scheduling. Task status sensors expose calendar failures through their existing `entity_warnings` and `has_entity_warning` attributes.

Tasks that would have opened and ended entirely during an outage are not queued retrospectively. On recovery, the scheduler evaluates the current eligible occurrences. If a previously opened occurrence is absent from a successful response, calendar-end completion retains the existing recorded-end fallback.

### Completing tasks early

Eligible upcoming completion-relative, weekly, monthly and yearly tasks with manual completion enabled show a **Complete early** button. Completing a task early satisfies its next occurrence without opening or announcing it. Completion-relative tasks restart their interval from the actual completion date; fixed schedules retain their calendar alignment.

After early completion, the button shows **Completed today** and remains disabled until the next local calendar day. Open tasks use the normal **Done** button.

## Sensors and automations

Each task exposes a status sensor with open or closed state, due dates, opening and completion timestamps, recent history and entity warnings.

Three registered aggregate sensors are available. They are managed at integration level, independently of individual tasks, and keep their existing default entity IDs and attributes. Home Assistant's entity registry permits renaming; if an unrelated entity already occupies a default ID, Home Assistant may assign a suffix. Check the actual IDs after upgrading before changing automations:

| Entity | Purpose |
| --- | --- |
| `sensor.household_tasks_open_names` | Number of outstanding tasks, with `names`, `tasks`, `count` and `announcement` attributes. |
| `sensor.household_tasks_latest_open` | Friendly name of the most recently opened outstanding task, or `none`. Includes `task_name`, `opened_at` and `open_count`. |
| `sensor.household_tasks_errors` | Number of tasks needing attention (0 when healthy), including closed tasks. Includes `errors` (task names, entry IDs and individual warnings), `summary` (full readable text) and `count`. The numeric state avoids truncating warnings at the HA state length limit. |

Use the announcement text in an automation or voice assistant:

```jinja2
{{ state_attr('sensor.household_tasks_open_names', 'announcement') }}
```

Retrieve the list of outstanding task names:

```jinja2
{{ state_attr('sensor.household_tasks_open_names', 'names') }}
```

Retrieve all diagnostic messages for notifications without a custom template sensor:

```jinja2
{{ state_attr('sensor.household_tasks_errors', 'summary') }}
```

A change to the latest-open sensor does not necessarily mean a new task opened: it may also mean the newest task was completed. Consider the `open_count` and `opened_at` attributes when building notifications.

The integration registers backend actions for completion and early completion. The unfinished skip, snooze and reopen actions have been removed. Previously snoozed outstanding tasks are restored on evaluation after upgrade; existing historical records are retained.

### Task configuration validation

New and edited tasks validate the active rules before saving. Internal names, friendly names and categories are limited to 128 characters; state values to 255 and optional calendar filters to 512. Numeric thresholds must be finite. Schedule numbers must be whole numbers within the displayed limits. Date-entity offsets support -3650 to 3650 days; calendar offsets remain 0 to 365 days. Calendar-end rules require a calendar trigger and trigger-inactive rules require a numeric or state trigger.

Entity IDs must be valid Home Assistant entity IDs, but devices need not be online to configure a task. Optional first due dates, calendar filters and areas can be cleared. Existing stored configurations are not automatically rewritten; if an older value exceeds the new limits, correct it when editing the task.

### Completion action inputs

Both `household_tasks.complete` and `household_tasks.complete_early` accept exactly one non-blank text field: `entry_id` (the exact config entry ID, available as `task_entry_id` on the status sensor) or `task` (the exact internal task name or config entry title). The built-in dashboard uses `entry_id`. For example:

```yaml
action: household_tasks.complete
data:
  task: change_bedding
```

Names are case-sensitive. If a name matches multiple tasks, use the exact `entry_id` instead. Unknown identifiers, both selectors together, non-text or blank values and unexpected fields are rejected. Update any automation that previously relied on ignored extra fields or fallback between selectors.

### Completion action permissions

The custom `household_tasks.complete` and `household_tasks.complete_early` actions respect Home Assistant user permissions. Active administrators can complete eligible tasks; other authenticated users must have control permission on the selected task's registered completion button. A missing or disabled completion button prevents non-administrators from using the custom actions. Renaming a button does not change the identity used for permission checks.

Home Assistant internal calls without a user ID, such as scheduled automations, remain supported. The standard `button.press` action uses Home Assistant's built-in entity permission checks. Task-specific completion rules still apply to both routes. These checks do not restrict visibility of task information; entity visibility and access are managed through Home Assistant.

## Troubleshooting and limitations

- Date-entity triggers do not open tasks from retained attributes while an entity is unknown, unavailable or empty. Available entities may provide a valid date/timestamp in their primary state or in a `date`/`timestamp` attribute. Invalid readings produce a warning; independent closing rules still apply.
- Malformed individual history records are retained unchanged and affected tasks are paused (including manual completion). The status sensor reports an unknown state and a warning. Healthy tasks continue to operate. Back up your installation and restore valid history from a backup with Home Assistant stopped; do not delete/recreate the task unless you intend to discard its history. Invalid root history still prevents setup. No automatic repair or migration is performed.
- Legacy names longer than the Home Assistant state limit are shortened only in the latest-open sensor state; its `task_name` attribute and announcement names retain the full value. Edit excessively long names to resolve the warning.

- The dashboard resource must be added manually once.
- Weekly recurrence supports one weekday per task.
- Monthly recurrence is configured as every month in the current editor.
- The scheduler subscribes only to entities used by active opening and closing rules, sharing one subscription per entity. Configuration changes and unloads refresh these subscriptions; the one-minute evaluation timer remains as a fallback and for scheduled tasks. Background evaluations are coalesced per task: bursts of changes during a running evaluation request a follow-up pass using the current entity states, not a separate queued job for every event. This is a state-based scheduler, not a recorder of brief intermediate state transitions. Shared history writes remain serialized. Direct circular dependencies between task status sensors are rejected in the configuration wizard when their registry identities are known. Aggregate sensors are also unsuitable as task dependencies because their values depend on every task. Existing cycles pause automatic opening and closing while preserving history and allowed manual completion; edit the rules to resolve them. Indirect loops through external templates, automations or helpers are not detected. Unloading a task removes its subscriptions and drains pending work before a reload; deleting it removes its history under the same lock. The periodic timer and registry rename listener are suspended when no tasks are loaded (the timer remains active while a history write is pending) and restored when a task is added. Aggregate sensors remain available for an empty task list.
- When Home Assistant reports an entity ID rename, the integration attempts to update associated task references automatically.
- Missing or unavailable dependencies are exposed through `entity_warnings` and `has_entity_warning` on task status sensors and summarised by `sensor.household_tasks_errors`. Check the warning panel, the sensor's `summary` attribute and Home Assistant logs if a task is not behaving as expected.
- Calendar retrieval, task editing, sensor recovery and timezone handling have automated coverage; live provider-specific behaviour and additional edge cases still require testing.
- Automated Python tests run on GitHub Actions, but passing tests do not establish full runtime compatibility across Home Assistant versions.

## Privacy and data handling

Household Tasks processes task data inside Home Assistant. It has no integration-level telemetry, analytics or external network client. It uses Home Assistant's calendar service to retrieve events; the calendar provider may independently communicate with external services.

| Data | Location and retention |
| --- | --- |
| Task names, categories, areas, entity references and rule settings | Home Assistant config entries, until the entry is removed. |
| Task lifecycle timestamps, occurrence identifiers, rule signatures and completion records (including the authenticated HA account display name when available) | `.storage/household_tasks.history`; up to the latest 100 lifecycle events per task when new events are recorded. Calendar occurrence identifiers include event titles and start times, and rule signatures may include calendar filters or expected entity states. |
| Calendar results | In-memory cache containing event start/end and summary/message only. Descriptions, locations, attendees and other provider metadata are not retained by the integration's cache. Fresh cache is reused for up to five minutes; during failures a cache may be consulted for display for less than 30 minutes. Expired entries are pruned during scheduler sweeps; unused calendar data is discarded when the last referencing task unloads. Responses invalidated during a request are discarded rather than trusted. |
| Status and aggregate sensors | Task names, due dates, opening/completion times, recent history (up to 20 events, including completion display names where recorded), warnings and announcement text are exposed as Home Assistant entity states/attributes. |

The history store requests Home Assistant's private-file mode on writes. It is not encrypted by the integration, and this does not protect data from administrators, privileged add-ons or backups. Existing file permissions depend on the platform and when the file is next written.

Task deletion removes the task's integration history and saves the remaining history. History writes use atomic private-file storage and are checked via Home Assistant's storage load API; detectable failures keep the current history in memory, display a warning and retry on subsequent scheduler ticks. A failed manual completion write reports that the change is in memory only. A restart before recovery can lose unsaved changes. Home Assistant may defer writes at shutdown; verification is not a guarantee of physical disk durability. Home Assistant Recorder, backups, logs and other automations may retain copies independently. Deleting a task does not erase those copies. Use Home Assistant's own retention and purge controls where appropriate.

Routine background evaluation and warning-publication errors log a task entry identifier without the exception payload. Detailed tracebacks are available with debug logging and may contain private information. Other Home Assistant components and service calls may generate their own logs.

Entity visibility is governed by Home Assistant. The card is not a separate privacy boundary. Automations that send task names or announcements to voice assistants, TVs, notifications or external services may disclose those values outside Home Assistant. Consider using generic task names for sensitive activities, restricting access to backups and logs, and redacting calendar titles, entity IDs and task details before sharing support information.

Status and aggregate entities suppress unchanged payload updates, reducing unnecessary state-machine work without excluding attributes from Recorder. Options reloads retain aggregate membership until the reload finishes to avoid a transient disappearance/reappearance of outstanding tasks. A genuine task name change or latest-task change can still trigger existing state-based automations. The integration does not automatically change Recorder settings, purge backups or migrate existing occurrence identifiers. Existing automations and task scheduling identities are preserved.

For security issues, follow the [security policy](SECURITY.md). For ordinary bug reports or feature requests, use [GitHub Issues](https://github.com/thomtom24/HA-Household-Tasks/issues). Release-specific changes are available through [GitHub Releases](https://github.com/thomtom24/HA-Household-Tasks/releases) and repository history.

## Development workflow security

GitHub Actions dependencies are pinned to full commit SHAs and Dependabot proposes weekly action updates for review. Workflow repository permissions are read-only, and checkout steps do not persist Git credentials. The required test workflow runs both Python and JavaScript regression tests.

To regenerate branding PNGs, run **Generate Home Assistant brand assets** under GitHub Actions or update the source SVG in a pull request. Download the `household-tasks-brand-assets` artifact (retained for seven days), review the PNGs and include them under `custom_components/household_tasks/brand/` in a normal pull request. The workflow no longer pushes directly to the protected main branch.

## AI-assisted development disclaimer

This project was produced using ChatGPT in response to human prompts and direction. It was not created solely by a human developer. The project owner provides requirements, reviews changes and participates in testing, while ChatGPT generates and assists with implementation, documentation and automated tests.

AI-generated code may contain errors, security issues or unexpected behaviour. The integration is provided as-is, without guarantees of reliability or suitability for any particular purpose. Please review and test it in your own environment before relying on it.

## Licence and contributing

Released under the [MIT licence](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) for development and testing guidance. HACS and hassfest checks run in GitHub Actions. The card supports renamed task sensors and uses Home Assistant's configured timezone for calendar dates. Card text remains English; full multilingual frontend support is not included in this release.

## About and support

- Website: [www.tombale.me](https://www.tombale.me)
- If you find this project useful and would like to support its development, you can [buy me a beer](https://buymeacoffee.com/tombale).

Support is entirely optional.
