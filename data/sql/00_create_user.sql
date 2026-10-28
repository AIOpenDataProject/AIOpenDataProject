-- 00_create_user.sql : 우리 앱 전용 계정 만들기 (처음 한 번만)
-- SYSTEM 계정으로 PDB(XEPDB1 또는 FREEPDB1)에 접속한 상태에서 실행하세요.
-- 비밀번호는 각자 정해서 바꾸고, 이 파일에 적은 채로 커밋하지 마세요.

CREATE USER playlist IDENTIFIED BY "여기에_비밀번호"
  DEFAULT TABLESPACE users
  QUOTA UNLIMITED ON users;

GRANT CREATE SESSION, CREATE TABLE, CREATE VIEW, CREATE SEQUENCE TO playlist;
