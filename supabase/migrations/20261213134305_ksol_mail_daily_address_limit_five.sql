alter table ksol_mail.settings add constraint settings_max_sends_five_check check (max_sends between 1 and 5);
alter table ksol_mail.settings drop constraint settings_max_sends_check;
update ksol_mail.settings set max_sends=5 where max_sends=3;
