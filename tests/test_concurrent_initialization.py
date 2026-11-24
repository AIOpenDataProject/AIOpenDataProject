"""Concurrent first-screen requests must share one DB pool and one dataset."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Lock
from server.app import db, repository


def together(work):
    barrier = Barrier(8)
    def run(_):
        barrier.wait(timeout=5)
        return work()
    with ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(run, range(8)))


def test_first_requests_share_one_oracle_pool(monkeypatch):
    calls = []
    sentinel = object()
    monkeypatch.setattr(db, '_pool', None)
    monkeypatch.setattr(db.config, 'ORACLE_USER', 'test')
    monkeypatch.setattr(db.config, 'ORACLE_PASSWORD', 'test')
    def create(**kwargs):
        calls.append(1)
        return sentinel
    monkeypatch.setattr(db.oracledb, 'create_pool', create)
    assert all(value is sentinel for value in together(db.get_pool))
    assert len(calls) == 1


def test_first_requests_share_one_dataset_snapshot(monkeypatch):
    calls = []
    sentinel = object()
    monkeypatch.setattr(repository, '_cache', {'dataset': None, 'loaded_at': 0})
    monkeypatch.setattr(repository, 'Dataset', lambda data: sentinel)
    def load():
        calls.append(1)
        return {}
    monkeypatch.setattr(repository, 'read_all_tables', load)
    assert all(value is sentinel for value in together(repository.get_dataset))
    assert len(calls) == 1
