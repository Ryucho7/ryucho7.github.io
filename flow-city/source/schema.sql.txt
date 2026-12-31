-- 모든 금액은 원, 원두는 g, 우유는 mL 단위다. 날짜는 세션의 한국시간을 사용한다.
create table command_log(id uuid primary key, action text not null, target text not null, at timestamptz default now());
create table catalog(id int primary key, name text not null, initials text not null, category text not null,
 price int not null check(price>0), active boolean not null default true, rev bigint not null default 1);
-- 원본 변경과 같은 커밋으로 색인 요청을 남긴다. 재처리는 상품별 최신 버전을 읽는다.
create table changes(id bigserial primary key, sku int not null, published boolean default false, applied boolean default false);
create index backlog on changes(id) where not applied;
create function record_change() returns trigger language plpgsql as $$
begin
 if TG_OP='UPDATE' then new.rev:=old.rev+1; end if;
 insert into changes(sku) values(new.id);
 return new;
end $$;
create trigger catalog_cdc before insert or update on catalog for each row execute function record_change();
insert into catalog(id,name,initials,category,price) values
 (1,'아메리카노','ㅇㅁㄹㅋㄴ','커피',4000),(2,'카페라떼','ㅋㅍㄹㄸ','커피',5000),
 (3,'바닐라라떼','ㅂㄴㄹㄹㄸ','커피',5500),(4,'말차라떼','ㅁㅊㄹㄸ','차',5500),
 (5,'아이스 아메리카노','ㅇㅇㅅㅇㅁㄹㅋㄴ','커피',4500),(6,'자몽차','ㅈㅁㅊ','차',4900),
 (7,'딸기 케이크','ㄸㄱㅋㅇㅋ','디저트',6900),(8,'치즈 케이크','ㅊㅈㅋㅇㅋ','디저트',6500);
create table sales(id uuid primary key, sku int not null, price int not null, rev bigint not null,
 verdict text not null, at timestamptz default now());
create table fleet(store int primary key, version bigint default 0);
insert into fleet(store) select generate_series(1,10000);
create table lots(id bigserial primary key, station text not null, ingredient text not null,
 qty int not null check(qty>=0), expires date not null);
insert into lots(station,ingredient,qty,expires) values
 ('부산','원두',360,current_date+3),('부산','원두',540,current_date+15),
 ('부산','우유',1800,current_date+2),('강남','우유',3600,current_date+5),
 ('부산','우유',300,current_date-1);
create table holds(id uuid primary key, state text not null, channel text not null, at timestamptz default now());
create table portions(hold_id uuid references holds, lot bigint references lots, qty int, primary key(hold_id,lot));
create table restock(ingredient text primary key, qty int not null);
create table coupons(campaign uuid, buyer uuid, ticket int check(ticket between 1 and 1000), primary key(campaign,buyer),unique(campaign,ticket));
create table releases(id int primary key, live text, previous text, candidate text, share int, faults int);
insert into releases values(1,'blue','blue','green',0,0);
create table audit(seq bigserial primary key, event text, color text, share int, failures int, at timestamptz default now());
