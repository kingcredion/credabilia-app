-- Runs the dealer buy-request reminders every 15 minutes (kept in its own file, apart from the tables and functions it calls).
select cron.schedule('dealer-request-reminders','*/15 * * * *','select public.send_dealer_request_reminders();');
