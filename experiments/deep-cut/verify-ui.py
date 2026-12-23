from playwright.sync_api import sync_playwright
from pathlib import Path
import os
base = os.environ.get("PREVIEW_URL", "http://127.0.0.1:4173")
qa = Path(__file__).resolve().parent / 'qa'
qa.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/bin/chromium'), args=['--no-sandbox'])
    desktop=browser.new_page(viewport={'width':1440,'height':1000}, device_scale_factor=1)
    errors=[]
    desktop.on('pageerror',lambda e:errors.append(str(e)))
    desktop.goto(base+'/quiz/')
    desktop.locator('#create-form').wait_for()
    assert desktop.evaluate('document.documentElement.scrollWidth <= innerWidth')
    desktop.screenshot(path=str(qa/'01-desktop-create.png'))
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'/quiz/')
    page.locator('#create-form').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(qa/'02-mobile-create.png'))
    page.locator('#quiz-title').fill('Fictional Friend Challenge')
    page.locator('#creator-name').fill('Demo Creator')
    page.locator('#timer').uncheck()
    page.locator('#creator-consent').check()
    qs=[('Name a fictional pet.','Cloud cat','Moon dog','Cloudcat'),('Name a fictional snack.','Star cookie','Sun cracker',''),('Name a fictional hobby.','Moon gardening','Space chess','')]
    for i,(prompt,a,b,alias) in enumerate(qs):
        page.locator(f'#q-{i}-prompt').fill(prompt)
        page.locator(f'#q-{i}-a-0').fill(a)
        page.locator(f'#q-{i}-a-0-tier').select_option('100')
        page.locator(f'#q-{i}-a-0-aliases').fill(alias)
        page.locator(f'#q-{i}-a-1').fill(b)
        page.locator(f'#q-{i}-a-1-tier').select_option('30')
    page.locator('#q-0-prompt').scroll_into_view_if_needed()
    page.screenshot(path=str(qa/'06-mobile-builder.png'))
    page.get_by_role('button',name='Publish unlisted quiz').click()
    page.get_by_role('heading',name='Your quiz is ready.').wait_for()
    play=page.get_by_label('Friends’ play link',exact=True).input_value()
    edit=page.get_by_label('Private edit link · do not share',exact=True).input_value()
    assert '#edit=' in edit and '#edit=' not in play
    # Mask capability URLs in evidence of sharing, not shared publicly.
    page.screenshot(path=str(qa/'03-mobile-share.png'),mask=[page.locator('.link-box input')], mask_color='#253247')
    player=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
    player.on('pageerror',lambda e:errors.append(str(e)))
    player.goto(play)
    player.locator('#player-nick').fill('Demo Friend')
    player.get_by_role('button',name='Begin quiz').click()
    try:
        player.get_by_text('Question 1 of 3',exact=True).wait_for()
    except Exception:
        print(player.locator('body').inner_text());raise
    assert 'Cloud cat' not in player.locator('body').inner_text()
    player.screenshot(path=str(qa/'04-mobile-play.png'))
    player.locator('#guess').fill('Cloudcat')
    player.get_by_role('button',name='Lock in').click()
    player.get_by_text('Question 2 of 3',exact=True).wait_for()
    player.locator('#guess').fill('unrelated')
    player.get_by_role('button',name='Lock in').click()
    player.get_by_text('Question 3 of 3',exact=True).wait_for()
    player.locator('#guess').fill('Space chess')
    player.get_by_role('button',name='Lock in').click()
    player.get_by_role('heading',name='That’s a deep cut.').wait_for()
    player.get_by_text('130 pts',exact=True).wait_for()
    assert 'Demo Friend' in player.locator('body').inner_text()
    player.screenshot(path=str(qa/'05-mobile-result.png'))
    # Confirm private owner edit view and revoke with UI.
    page.goto(edit)
    page.get_by_role('heading',name='Edit your quiz').wait_for()
    page.once('dialog',lambda dialog:dialog.accept())
    page.get_by_role('button',name='Revoke this quiz').click()
    page.get_by_role('heading',name='Quiz revoked.').wait_for()
    player.goto(play)
    player.get_by_role('heading',name='Well, that’s a plot twist.').wait_for()
    assert not errors, errors
    print('PASS Chromium desktop/mobile layout, anonymous quiz creation, separate capability URLs, fresh guest browser, 3 actual guesses/130 pts, leaderboard, owner revoke, invalid link, no JS errors.')
    browser.close()
