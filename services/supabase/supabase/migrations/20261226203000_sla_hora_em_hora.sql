-- Análise de hora em hora (o agente sai na hora quando a fila está vazia) e 12 h para a revisão do moderador.
update public.app_settings
   set sla_run_hours_utc = '{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23}',
       sla_review_hours = 12;
