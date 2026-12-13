select cron.alter_job(jobid,active:=false) from cron.job where jobname='ksol-admin-otp-push-15m';
