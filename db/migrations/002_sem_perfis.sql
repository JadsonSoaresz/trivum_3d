-- Todos os usuários de uma empresa têm o mesmo acesso: o perfil deixa de existir.
drop trigger auditoria_usuario on usuario;
alter table usuario drop column perfil;
create trigger auditoria_usuario after insert or update on usuario for each row execute function auditar('nome','ativo');
