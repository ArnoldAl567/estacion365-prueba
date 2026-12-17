import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OrderFeed, StaffOrder } from '../../../models/operations.models';
import { OperationsPermissions } from '../navigation/operations-permissions';
import { OperationsSound } from '../settings/sound/operations-sound';
import { OperationsNotices } from '../shared/operations-notices';
import { OperationsFeed } from './operations-feed';

describe('Operations feed lifecycle', () => {
  function setup() {
    const api = { user: signal({ id: 1, role: 'admin' }), feed: jasmine.createSpy('feed') };
    const audio = { sound: signal(false), soundReady: signal(false), playSound: jasmine.createSpy('play').and.resolveTo() };
    TestBed.configureTestingModule({ providers: [OperationsFeed, OperationsPermissions,
      { provide: LocalOperationsApi, useValue: api }, { provide: OperationsSound, useValue: audio },
      { provide: OperationsNotices, useValue: { show: jasmine.createSpy('notice') } }] });
    return { api, audio, feed: TestBed.inject(OperationsFeed) };
  }
  function data(id: number): OrderFeed {
    return { orders: [{ id, number: String(id), status: 'pending' } as StaffOrder], summary: { todayCount: 1, todayTotalCents: 1200 } };
  }

  it('ignores an earlier session response even when the same user signs back in', async () => {
    const { api, feed } = setup();
    let resolveOld!: (value: OrderFeed) => void;
    api.feed.and.returnValue(new Promise<OrderFeed>(resolve => resolveOld = resolve));
    const old = feed.refresh();
    feed.reset();
    api.feed.and.resolveTo(data(2)); await feed.refresh();
    resolveOld(data(1)); await old;
    expect(feed.orders().map(order => order.id)).toEqual([2]);
    expect(feed.online()).toBeTrue();
  });

  it('does not report a stale connection failure over the new session', async () => {
    const { api, feed } = setup();
    let rejectOld!: (error: Error) => void;
    api.feed.and.returnValue(new Promise<OrderFeed>((_resolve, reject) => rejectOld = reject));
    const old = feed.refresh(); feed.reset();
    api.feed.and.resolveTo(data(2)); await feed.refresh();
    rejectOld(new Error('Old connection')); await old;
    expect(feed.connectionError()).toBe(''); expect(feed.online()).toBeTrue();
  });

  it('starts only one poller and clock, then removes both and the visibility listener', () => {
    const intervals = spyOn(window, 'setInterval').and.returnValues(101, 102);
    const clear = spyOn(window, 'clearInterval');
    const remove = spyOn(document, 'removeEventListener').and.callThrough();
    const { feed } = setup(); feed.start(); feed.start();
    expect(intervals.calls.count()).toBe(2);
    TestBed.resetTestingModule();
    expect(clear).toHaveBeenCalledWith(101); expect(clear).toHaveBeenCalledWith(102);
    expect(remove).toHaveBeenCalledWith('visibilitychange', jasmine.any(Function));
    feed.start();
    expect(intervals.calls.count()).toBe(2);
  });

  it('announces new arrivals once while leaving the initial snapshot silent', async () => {
    const { api, audio, feed } = setup();
    api.feed.and.resolveTo(data(1)); await feed.refresh();
    expect(audio.playSound).not.toHaveBeenCalled();
    api.feed.and.resolveTo(data(2)); await feed.refresh(); await feed.refresh();
    expect(audio.playSound).toHaveBeenCalledTimes(1);
  });

  it('does not start delayed initialization after its panel has already been destroyed', () => {
    const intervals = spyOn(window, 'setInterval');
    const { feed } = setup();
    TestBed.resetTestingModule();
    feed.start();
    expect(intervals).not.toHaveBeenCalled();
  });
});
