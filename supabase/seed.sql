insert into public.departments(code,name) values
('PC','Production Control'),('SPEC','Specifications'),('MT','Materials'),('PCP','Production Planning and Control'),('QA','Quality Assurance'),('CO','Cost Optimization')
on conflict(code) do update set name=excluded.name;

insert into public.squads(code,name,annual_target) values
('S01','SQUAD 01',1500000),('S02','SQUAD 02',1575000),('S03','SQUAD 03',1650000),('S04','SQUAD 04',1725000),
('S05','SQUAD 05',1800000),('S06','SQUAD 06',1900000),('S07','SQUAD 07',1950000),('S08','SQUAD 08',2025000)
on conflict(code) do update set name=excluded.name,annual_target=excluded.annual_target;

with members(squad_code,member_name,department_code,member_role) as (values
('S01','Lucas Alfonso Brigatto','PC','Líder'),('S01','Felipe Vizentin Maia','SPEC','Membro'),('S01','Lucas Almeida Franco','MT','Membro'),('S01','Matheus de Lima Macedo','PCP','Membro'),('S01','Arthur Locatelli Santurbano','QA','Membro'),
('S02','Sergio Henrique Pinto','PC','Líder'),('S02','Thierry Franco Monteiro','SPEC','Membro'),('S02','Gabriel Mendes Gozzer','MT','Membro'),('S02','Caio Marchesani Schoereder','PCP','Membro'),('S02','Lucas de Oliveira Rodrigues','QA','Membro'),('S02','Rayan Queiroz Harder','CO','Membro'),
('S03','Leandro Zaidan Nunes','PC','Líder'),('S03','Jessica Pereira da Silva','SPEC','Membro'),('S03','Felipe Freire Ramos','MT','Membro'),('S03','Tiago da Silva de Lara','PCP','Membro'),('S03','Julio Cesar Barreiro de Lima','QA','Membro'),
('S04','Debora Vitoria Oliveira Medeiros','PC','Líder'),('S04','Ramon Victor Fortes','SPEC','Membro'),('S04','Ricardo Martins dos Santos','MT','Membro'),('S04','Linda Helena Coutinho Andraues','PCP','Membro'),('S04','Felipe Gregolin','QA','Membro'),
('S05','Thiago Cazemiro Almeida Pina','PC','Líder'),('S05','Raphael Garcia Domingues','SPEC','Membro'),('S05','Maria Fernanda Baptista de Oliveira','MT','Membro'),('S05','Levi Buck Borges','PCP','Membro'),('S05','Rafael Tezoto','QA','Membro'),('S05','Kaue Rossato','CO','Membro'),
('S06','Douglas Demaret Black Neto','PC','Líder'),('S06','Giovanni Gustavo Gobbo','SPEC','Membro'),('S06','Henrique Zandoná Berto','MT','Membro'),('S06','Lucas Dias do Val','PCP','Membro'),('S06','Eric Tadeu Reis','QA','Membro'),
('S07','Daniela Resende Lima','PC','Líder'),('S07','Monique de Godoi Ribeiro','SPEC','Membro'),('S07','Rodrigo Carradore','MT','Membro'),('S07','Moises Kwon','QA','Membro'),
('S08','Samuel de Francisco Lazarim','PC','Líder'),('S08','Fabio Giordani','SPEC','Membro'),('S08','Henrique Zandoná Berto','MT','Membro'))
insert into public.squad_members(squad_id,member_name,department_id,member_role)
select s.id,m.member_name,d.id,m.member_role from members m join public.squads s on s.code=m.squad_code join public.departments d on d.code=m.department_code
where not exists(select 1 from public.squad_members sm where sm.squad_id=s.id and sm.member_name=m.member_name);
