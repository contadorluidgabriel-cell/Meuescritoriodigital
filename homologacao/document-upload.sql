alter table med_security.portal_v16_events
  drop constraint portal_v16_events_event_check,
  add constraint portal_v16_events_event_check check (
    event in ('issue','recover','activate','permissions','revoke','publish','unpublish','request-status','document-upload')
  );
