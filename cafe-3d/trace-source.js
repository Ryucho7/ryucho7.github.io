// 상점가 배포 소스에서 자동 생성한 코드 발췌다. 원본 변경 후 street/소스발췌.cjs로 갱신한다.
window.StreetSource={
  "menu": [
    {
      "method": "ShopService.accept",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/StoreFlow/src/main/java/io/github/ryucho7/store/ShopService.java#L109-L111",
      "first": 109,
      "highlight": 110,
      "lines": [
        "        if(find(api.tickets().get(\"orders\"),e.shop(),e.id())==null){",
        "            require(shop.accepting(),\"지금은 신규 주문을 받지 않아요.\");",
        "            for(var item:shop.menu())require(item.available()||e.items().get(item.slot())==0,\"품절된 메뉴가 있어요.\");"
      ]
    },
    {
      "method": "ShopService.accept",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/StoreFlow/src/main/java/io/github/ryucho7/store/ShopService.java#L124-L126",
      "first": 124,
      "highlight": 124,
      "lines": [
        "        cmd.putAll(Map.of(\"channel\",e.channel(),\"items\",e.items(),\"prices\",shop.menu().stream().map(Item::price).toList(),",
        "            \"seat\",seat,\"visit\",visit,\"auto\",shop.auto()));",
        "        return api.order(cmd);"
      ]
    }
  ],
  "order": [
    {
      "method": "StreetOrders.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/src/main/java/io/github/ryucho7/orderflow/street/StreetOrders.java#L103-L108",
      "first": 103,
      "highlight": 104,
      "lines": [
        "        db.update(\"\"\"",
        "            insert into street.receipt(shop,id,number,channel,seat,visit,items,qty,amount,auto,start_ms,created_ms,delivered_ms,step)",
        "            values(?,?,?,?,?,?,?,?,?,?,?,?,?,0)",
        "            \"\"\",shop,c.id(),last+1,c.channel(),c.seat(),c.visit(),items,qty,amount,c.auto(),start,now,c.auto()?start+11300:null);",
        "        db.update(\"update street.serial set number=number+1,revision=revision+1 where shop=?\",shop);",
        "        return new Result(true,last+1);"
      ]
    }
  ],
  "advance": [
    {
      "method": "StreetOrders.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/src/main/java/io/github/ryucho7/orderflow/street/StreetOrders.java#L71-L75",
      "first": 71,
      "highlight": 72,
      "lines": [
        "            int updated=db.update(\"\"\"",
        "                update street.receipt set step=step+1,start_ms=?,delivered_ms=case when step=2 then ? end",
        "                where shop=? and id=? and not auto and step=?",
        "                \"\"\",now,now,shop,c.id(),c.step());",
        "            require(updated==1);"
      ]
    }
  ],
  "wait": [
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L49-L50",
      "first": 49,
      "highlight": 50,
      "lines": [
        "            require(seq<1000);",
        "            db.update(\"insert into visit(shop,id,number,people,status) values(?,?,?,?,'대기')\",shop,c.id(),++seq,c.people());"
      ]
    }
  ],
  "call": [
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L59-L60",
      "first": 59,
      "highlight": 60,
      "lines": [
        "                    require(db.queryForObject(\"select count(*) from visit where shop=? and status in ('호출','이용 중')\",Integer.class,shop)<3);",
        "                    yield \"호출\";"
      ]
    },
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L74-L76",
      "first": 74,
      "highlight": 74,
      "lines": [
        "            db.update(\"update visit set seat=?, status=? where shop=? and id=?\",seat,status,shop,c.id());",
        "        }",
        "        db.update(\"update line_state set seq=?,revision=revision+1 where shop=?\",seq,shop);"
      ]
    }
  ],
  "seat": [
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L64-L66",
      "first": 64,
      "highlight": 66,
      "lines": [
        "                    seat=c.seat();",
        "                    require(db.queryForObject(\"select count(*) from visit where shop=? and seat=? and status='이용 중'\",Integer.class,shop,seat)==0);",
        "                    yield \"이용 중\";"
      ]
    },
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L74-L76",
      "first": 74,
      "highlight": 74,
      "lines": [
        "            db.update(\"update visit set seat=?, status=? where shop=? and id=?\",seat,status,shop,c.id());",
        "        }",
        "        db.update(\"update line_state set seq=?,revision=revision+1 where shop=?\",seq,shop);"
      ]
    }
  ],
  "leave": [
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L68-L69",
      "first": 68,
      "highlight": 69,
      "lines": [
        "                case \"leave\" -> {",
        "                    require(v.status().equals(\"이용 중\"));yield \"퇴장\";"
      ]
    },
    {
      "method": "WaitingApi.apply",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L74-L76",
      "first": 74,
      "highlight": 74,
      "lines": [
        "            db.update(\"update visit set seat=?, status=? where shop=? and id=?\",seat,status,shop,c.id());",
        "        }",
        "        db.update(\"update line_state set seq=?,revision=revision+1 where shop=?\",seq,shop);"
      ]
    }
  ],
  "occupied": [
    {
      "method": "WaitingApi.state",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/street/WaitingFlow/src/main/java/io/github/ryucho7/waiting/WaitingApi.java#L26-L28",
      "first": 26,
      "highlight": 27,
      "lines": [
        "        return new State(db.queryForObject(\"select sum(revision) from line_state\",Long.class),",
        "            db.query(\"select shop,id,number,people,status,seat from visit order by shop,number\",",
        "                (rs,n)->new Visit(rs.getInt(1),rs.getString(2),rs.getInt(3),rs.getInt(4),rs.getString(5),rs.getInt(6))));"
      ]
    }
  ],
  "screen": [
    {
      "method": "StreetOrders.state",
      "link": "https://github.com/Ryucho7/orderflow/blob/3ab5080e2dcd2f9f6ed2d5a4ce2d80cfd47e7177/src/main/java/io/github/ryucho7/orderflow/street/StreetOrders.java#L46-L49",
      "first": 46,
      "highlight": 46,
      "lines": [
        "        var orders=db.query(\"select * from street.receipt order by shop,number\",(rs,n)->",
        "            new Receipt(rs.getInt(\"shop\"),rs.getString(\"id\"),rs.getInt(\"number\"),rs.getString(\"channel\"),",
        "              rs.getInt(\"seat\"),rs.getString(\"visit\"),Arrays.stream(rs.getString(\"items\").split(\",\")).map(Integer::valueOf).toList(),",
        "              rs.getInt(\"qty\"),rs.getInt(\"amount\"),rs.getBoolean(\"auto\"),rs.getLong(\"start_ms\"),rs.getLong(\"created_ms\"),rs.getInt(\"step\")));"
      ]
    }
  ],
  "sale": [
    {
      "method": "StreetBook.detail",
      "link": "https://github.com/Ryucho7/settlementflow/blob/a23bebacfe06aa3657e15da03cd3d94f7758b069/src/main/java/io/github/ryucho7/settlement/street/StreetBook.java#L90-L92",
      "first": 90,
      "highlight": 90,
      "lines": [
        "        return db.query(\"select shop,number,day,delivered_ms,gross,fee,gross-fee from street.sale where shop=? and id=?\",",
        "            (rs,n)->new Detail(rs.getInt(1),rs.getInt(2),rs.getString(3),rs.getLong(4),",
        "                rs.getInt(5),rs.getInt(6),rs.getInt(7)),shop,id).stream().findFirst();"
      ]
    }
  ]
};
