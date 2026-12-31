-- 임시 장부 한 개를 요청별 메모리 DB로 복원한다. 날짜는 한국시간, 시각은 오프셋이 있는 값이다.
create table catalog(id integer primary key, name text, initials text, category text, price integer,active integer default 1,rev integer default 1);
create trigger version after update of price,active on catalog begin update catalog set rev=old.rev+1 where id=new.id; end;
create table sales(id text primary key,sku integer,price integer,rev integer,verdict text,at text default(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table lots(id integer primary key,station text,ingredient text,qty integer check(qty>=0),expires text);
insert into lots(station,ingredient,qty,expires) values
 ('부산','원두',360,date('now','+9 hours','+3 days')),('부산','원두',540,date('now','+9 hours','+15 days')),
 ('부산','우유',1800,date('now','+9 hours','+2 days')),('강남','우유',3600,date('now','+9 hours','+5 days')),
 ('부산','우유',300,date('now','+9 hours','-1 day'));
create table holds(id text primary key,state text,channel text,at text);
create table portions(hold_id text,lot integer,qty integer,primary key(hold_id,lot));
create table restock(ingredient text primary key,qty integer);
create table releases(id integer primary key,live text,previous text,candidate text,share integer,faults integer);
insert into releases values(1,'blue','blue','green',0,0);
create table audit(seq integer primary key,event text,color text,share integer,failures integer,at text default(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table command_log(id text primary key,action text,target text);
create table requests(id text primary key,action text,target text);
create table activity(campaign text,entries integer,my_rank integer,fleet integer,ver integer);
insert into activity values(lower(hex(randomblob(16))),0,0,0,0);
create table popularity(sku integer primary key,n integer);
create table pulse(tick integer);
