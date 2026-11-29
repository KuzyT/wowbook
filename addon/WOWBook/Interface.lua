local _, ns = ...
local panel, title, titleText, picker, cover, positionText, statusText, bar, toggle, stop, player, book
local options, draw, appliedIncoming, displayedTitle
local paper, scrollArt, barBackground, skin
local iconButtons = {}
local white = "Interface\\Buttons\\WHITE8X8"
local icons = "Interface\\AddOns\\WOWBook\\Icons\\"
local bookIcon = icons .. "WOWBook.tga"
local skins = {
    dark = {
        bg = {0.05, 0.07, 0.09, 0.97}, edge = {0.35, 0.40, 0.44, 1},
        title = {0.97, 0.86, 0.64}, text = {1, 1, 1}, status = {0.90, 0.78, 0.53}, icons = {1, 1, 1},
        progress = {0.76, 0.64, 0.43}, track = {0.19, 0.22, 0.25},
    },
    map = {
        bg = {0.87, 0.77, 0.58, 1}, edge = {0.39, 0.26, 0.14, 1},
        title = {0.28, 0.12, 0.05}, text = {0.19, 0.12, 0.07}, status = {0.42, 0.19, 0.09}, icons = {0.32, 0.22, 0.15},
        progress = {0.50, 0.24, 0.12}, track = {0.62, 0.49, 0.33},
    },
}
local strings = GetLocale() == "ruRU" and {
    choose = "Выбрать аудиокнигу", hide = "Скрыть WOWBook", settings = "Настройки плеера",
    compact = "Компактный плеер", catquest = "Пауза при озвучке CatQuest", talking = "Пауза при репликах WoW",
    back = "Назад на 15 секунд", forward = "Вперёд на 15 секунд", pause = "Пауза",
    play = "Воспроизвести", stop = "Остановить и сохранить позицию", empty = "Нет книг",
    failed = "Аудио недоступно", waiting = "Пауза: озвучка", launcher = "Показать или скрыть WOWBook",
    autoplay = "Автовоспроизведение при входе", appearance = "Оформление", dark = "Тёмное", map = "Карта",
    moveLauncher = "Перетащи, чтобы переместить кнопку",
} or {
    choose = "Choose an audiobook", hide = "Hide WOWBook", settings = "Player settings",
    compact = "Compact player", catquest = "Pause for CatQuest", talking = "Pause for Talking Head dialogue",
    back = "Back 15 seconds", forward = "Forward 15 seconds", pause = "Pause",
    play = "Play", stop = "Stop and keep your place", empty = "No books",
    failed = "Audio unavailable", waiting = "Waiting for dialogue", launcher = "Show or hide WOWBook",
    autoplay = "Play automatically on login", appearance = "Appearance", dark = "Dark", map = "Map",
    moveLauncher = "Drag to move the button",
}

local function label(seconds)
    seconds = math.floor(seconds)
    return ("%d:%02d:%02d"):format(math.floor(seconds / 3600), math.floor(seconds / 60) % 60, seconds % 60)
end

local function remember(resume)
    if player then
        WoWBookHistory[book.id] = {position = player:Position(), resume = resume, incoming = appliedIncoming}
    end
end

local function selectBook(nextBook, autoplay)
    if book == nextBook then return end
    if player then
        remember(false)
        player:Stop()
    end
    book, player, appliedIncoming = nextBook, nil, nil
    options.selected = book and book.id
    if book then
        local initial, _, applied = ns.Bookmark(book)
        appliedIncoming = applied
        local function startFragment(index)
            local path = ("%s\\Audio\\%06d.ogg"):format(book.path, index - 1)
            local played, handle = PlaySoundFile(path, "Master")
            if played then return handle end
        end
        player = ns.NewPlayer(book.bounds, GetTime, startFragment, function(handle) StopSound(handle, 0) end, initial)
        player:Update(ns.IsSpeaking(options))
        if autoplay and initial < book.bounds[#book.bounds] then player:Toggle() end
    end
    draw()
end

local function visible(entry)
    return not options.hiddenDemos[entry.id]
end

local function chooseInitial(autoplay)
    local first
    for _, entry in ipairs(ns.books) do
        if visible(entry) then
            first = first or entry
            if entry.id == options.selected then first = entry; break end
        end
    end
    selectBook(first, autoplay)
    draw()
end

local function togglePanel()
    WoWBookHidden = panel:IsShown()
    panel:SetShown(not WoWBookHidden)
end

function WOWBook_OnCompartmentClick()
    if panel then togglePanel() end
end

local function addTooltip(control, text)
    control:SetScript("OnEnter", function(self)
        GameTooltip:SetOwner(self, "ANCHOR_TOP")
        GameTooltip:SetText(type(text) == "function" and text() or text)
        GameTooltip:Show()
    end)
    control:SetScript("OnLeave", function() GameTooltip:Hide() end)
end

local function iconButton(name, description, action, frameName)
    local button = CreateFrame("Button", frameName, panel)
    button:SetSize(25, 25)
    button:SetNormalTexture(icons .. name)
    button:SetHighlightTexture(white, "ADD")
    button:GetHighlightTexture():SetAlpha(0.13)
    addTooltip(button, description)
    button:SetScript("OnClick", action)
    iconButtons[#iconButtons + 1] = button
    return button
end

local function fitTitle()
    if not displayedTitle then return end
    if titleText.SetTextToFit then
        titleText:SetTextToFit(displayedTitle)
    else
        titleText:SetText(displayedTitle)
    end
end

local function applySkin()
    skin = skins[options.theme] or skins.dark
    local map = skin == skins.map
    paper:SetShown(map)
    if map and scrollArt then
        panel:SetBackdropColor(0, 0, 0, 0)
        panel:SetBackdropBorderColor(0, 0, 0, 0)
    else
        panel:SetBackdropColor(unpack(skin.bg))
        panel:SetBackdropBorderColor(unpack(skin.edge))
    end
    positionText:SetTextColor(unpack(skin.text))
    statusText:SetTextColor(unpack(skin.status))
    local shadow = skin == skins.map and 0 or 1
    titleText:SetFontObject(map and QuestTitleFont or GameFontNormal)
    if titleText.SetTextScale then titleText:SetTextScale(map and 0.84 or 1) end
    titleText:SetTextColor(unpack(skin.title))
    titleText:SetShadowOffset(shadow, -shadow)
    fitTitle()
    positionText:SetShadowOffset(shadow, -shadow)
    statusText:SetShadowOffset(shadow, -shadow)
    bar:SetStatusBarColor(unpack(skin.progress))
    barBackground:SetColorTexture(unpack(skin.track))
    for _, button in ipairs(iconButtons) do
        button:GetNormalTexture():SetVertexColor(unpack(skin.icons))
    end
end

local function playerAction(action)
    return function()
        if not player then return end
        player:Update(ns.IsSpeaking(options))
        action()
        draw()
    end
end

local function makePanel()
    panel = CreateFrame("Frame", "WOWBookPanel", UIParent, "BackdropTemplate")
    local height = 117
    panel:SetSize(336, height)
    if type(options.panelX) == "number" and type(options.panelY) == "number" then
        local previousHeight = tonumber(options.panelHeight) or 121
        -- Keep a panel docked at the bottom when its height changes.
        if previousHeight ~= height and math.abs(UIParent:GetHeight() + options.panelY - previousHeight) <= 2 then
            options.panelY = options.panelY + height - previousHeight
        end
        panel:SetPoint("TOPLEFT", UIParent, "TOPLEFT", options.panelX, options.panelY)
    else
        panel:SetPoint("TOPRIGHT", Minimap or UIParent, Minimap and "BOTTOMRIGHT" or "TOPRIGHT", -4, -25)
    end
    options.panelHeight = height
    panel:SetBackdrop({bgFile = white, edgeFile = white, edgeSize = 1})
    panel:SetFrameStrata("DIALOG")
    panel:SetMovable(true)
    panel:SetClampedToScreen(true)
    panel:EnableMouse(true)
    panel:RegisterForDrag("LeftButton")
    panel:SetScript("OnDragStart", panel.StartMoving)
    panel:SetScript("OnDragStop", function(self)
        self:StopMovingOrSizing()
        local scale = self:GetEffectiveScale() / UIParent:GetEffectiveScale()
        options.panelX = self:GetLeft() * scale - UIParent:GetLeft()
        options.panelY = self:GetTop() * scale - UIParent:GetTop()
        self:SetUserPlaced(false)
    end)

    paper = panel:CreateTexture(nil, "BORDER")
    paper:SetPoint("TOPLEFT", 1, -1)
    paper:SetPoint("BOTTOMRIGHT", -1, 1)
    local faction = UnitFactionGroup and UnitFactionGroup("player")
    if faction ~= "Alliance" and faction ~= "Horde" then faction = "Neutral" end
    local scroll = "TalkingHeads-" .. faction .. "-TextBackground"
    local atlasInfo = C_Texture and C_Texture.GetAtlasInfo
    scrollArt = atlasInfo and atlasInfo(scroll)
    if scrollArt then
        paper:SetAtlas(scroll)
    elseif atlasInfo and atlasInfo("QuestDetailsBackgrounds") then
        paper:SetAtlas("QuestDetailsBackgrounds")
    else
        paper:SetTexture("Interface\\QuestFrame\\QuestBG")
        paper:SetTexCoord(0, 0.586, 0, 0.65)
    end
    paper:SetAlpha(scrollArt and 1 or 0.75)
    cover = panel:CreateTexture(nil, "ARTWORK")
    cover:SetSize(84, 84)
    cover:SetPoint("LEFT", 12, 0)
    title = CreateFrame("Frame", nil, panel)
    title:SetHeight(24)
    titleText = title:CreateFontString("WOWBookBookTitle", "OVERLAY", "GameFontNormal")
    titleText:SetPoint("LEFT", title, "LEFT")
    titleText:SetPoint("RIGHT", title, "RIGHT")
    titleText:SetJustifyH("LEFT")
    titleText:SetWordWrap(false)
    titleText:SetMaxLines(1)
    if title.SetClipsChildren then title:SetClipsChildren(true) end
    title:HookScript("OnSizeChanged", fitTitle)
    if title.EnableMouseMotion then
        title:EnableMouseMotion(true)
        addTooltip(title, function() return displayedTitle or strings.empty end)
    end

    picker = iconButton("book", function()
        return book and book.title:gsub("|", "||") .. "\n" .. strings.choose or strings.choose
    end, function(self)
        MenuUtil.CreateContextMenu(self, function(_, menu)
            menu:CreateTitle("WOWBook")
            for _, entry in ipairs(ns.books) do
                if visible(entry) then
                    menu:CreateRadio(entry.title:gsub("|", "||"), function() return entry == book end,
                        function() selectBook(entry, false) end)
                end
            end
        end)
    end, "WOWBookBookPicker")
    picker:SetSize(22, 22)

    local close = iconButton("close", strings.hide, togglePanel)
    close:SetPoint("TOPRIGHT", -6, -10)
    local settings = iconButton("settings", strings.settings, function(self)
        MenuUtil.CreateContextMenu(self, function(_, menu)
            menu:CreateTitle("WOWBook")
            menu:CreateCheckbox(strings.compact, function() return options.compact end,
                function() options.compact = not options.compact; draw() end)
            menu:CreateCheckbox(strings.autoplay, function() return options.autoplay == true end,
                function() options.autoplay = options.autoplay ~= true end)
            if CatQuestCore then
                menu:CreateCheckbox(strings.catquest, function() return options.catquest ~= false end,
                    function() options.catquest = options.catquest == false end)
            end
            if C_TalkingHead then
                menu:CreateCheckbox(strings.talking, function() return options.talkingHead ~= false end,
                    function() options.talkingHead = options.talkingHead == false end)
            end
            for _, entry in ipairs(ns.books) do
                if entry.demo then
                    menu:CreateCheckbox(entry.title, function() return visible(entry) end, function()
                        options.hiddenDemos[entry.id] = visible(entry) or nil
                        chooseInitial(false)
                    end)
                end
            end
            menu:CreateTitle(strings.appearance)
            menu:CreateRadio(strings.dark, function() return skin == skins.dark end,
                function() options.theme = "dark"; applySkin() end)
            menu:CreateRadio(strings.map, function() return skin == skins.map end,
                function() options.theme = "map"; applySkin() end)
        end)
    end)
    settings:SetPoint("RIGHT", close, "LEFT", -4, 0)
    picker:SetPoint("RIGHT", settings, "LEFT", -4, 0)
    title:SetPoint("RIGHT", picker, "LEFT", -5, 0)

    positionText = panel:CreateFontString(nil, "ARTWORK", "GameFontHighlightSmall")
    positionText:SetPoint("TOPLEFT", title, "BOTTOMLEFT", 2, -8)
    statusText = panel:CreateFontString(nil, "ARTWORK", "GameFontHighlightSmall")
    statusText:SetPoint("TOPLEFT", positionText, "TOPRIGHT", 9, 0)
    statusText:SetPoint("TOPRIGHT", panel, "TOPRIGHT", -15, -43)
    statusText:SetJustifyH("LEFT")
    statusText:SetWordWrap(false)
    bar = CreateFrame("StatusBar", nil, panel)
    bar:SetPoint("TOPLEFT", title, "BOTTOMLEFT", 0, -29)
    bar:SetPoint("RIGHT", panel, "RIGHT", -15, 0)
    bar:SetHeight(7)
    bar:SetStatusBarTexture(white)
    barBackground = bar:CreateTexture(nil, "BACKGROUND")
    barBackground:SetAllPoints()
    bar:EnableMouse(true)
    bar:SetScript("OnMouseUp", playerAction(function()
        local mouse = GetCursorPosition() / bar:GetEffectiveScale()
        local fraction = math.max(0, math.min(1, (mouse - bar:GetLeft()) / bar:GetWidth()))
        player:Seek(fraction * book.bounds[#book.bounds])
    end))

    local back = iconButton("back", strings.back, playerAction(function() player:Seek(player:Position() - 15) end))
    back:SetPoint("TOPLEFT", bar, "BOTTOMLEFT", 0, -7)
    toggle = iconButton("play", function() return player and player.requested and strings.pause or strings.play end,
        playerAction(function() player:Toggle() end))
    toggle:SetPoint("LEFT", back, "RIGHT", 8, 0)
    stop = iconButton("stop", strings.stop, playerAction(function()
        player.requested = false
        player:Stop()
        remember(false)
    end))
    stop:SetPoint("LEFT", toggle, "RIGHT", 8, 0)
    local forward = iconButton("forward", strings.forward,
        playerAction(function() player:Seek(player:Position() + 15) end))
    forward:SetPoint("LEFT", stop, "RIGHT", 8, 0)
    applySkin()
end

draw = function()
    local showCover = book and book.cover and not options.compact
    cover:SetShown(not not showCover)
    if showCover then cover:SetTexture(book.path .. "\\cover") end
    title:SetPoint("TOPLEFT", showCover and 107 or 12, -11)
    local name = book and book.title:gsub("|", "||") or strings.empty
    if displayedTitle ~= name then
        displayedTitle = name
        fitTitle()
    end
    picker:SetEnabled(book ~= nil)
    local duration = book and book.bounds[#book.bounds] or 0
    local position = player and player:Position() or 0
    local status = ""
    if player and player.failed then
        status = strings.failed
    elseif player and player.requested and not player:IsPlaying() then
        status = strings.waiting
    end
    positionText:SetText(label(position) .. " / " .. label(duration))
    statusText:SetText(status)
    bar:SetMinMaxValues(0, math.max(1, duration))
    bar:SetValue(position)
    toggle:SetNormalTexture(icons .. (player and player.requested and "pause" or "play"))
    toggle:GetNormalTexture():SetVertexColor(unpack(skin.icons))
end

local function makeLauncher()
    if not Minimap then return end
    local button = CreateFrame("Button", "WOWBookMinimapButton", Minimap)
    button:SetSize(27, 27)
    local function place()
        local angle = options.minimapAngle
        button:ClearAllPoints()
        button:SetPoint("CENTER", Minimap, "CENTER",
            math.cos(angle) * (Minimap:GetWidth() / 2 + 2),
            math.sin(angle) * (Minimap:GetHeight() / 2 + 2))
    end
    local function followCursor()
        local centerX, centerY = Minimap:GetCenter()
        if not centerX then return end
        local mouseX, mouseY = GetCursorPosition()
        local scale = Minimap:GetEffectiveScale()
        options.minimapAngle = math.atan2(mouseY / scale - centerY, mouseX / scale - centerX)
        place()
    end
    if type(options.minimapAngle) == "number" then place() else button:SetPoint("BOTTOMLEFT", 3, 7) end
    button:SetFrameLevel(Minimap:GetFrameLevel() + 8)
    local face = button:CreateTexture(nil, "ARTWORK")
    face:SetSize(22, 22)
    face:SetPoint("CENTER", 0, 1)
    face:SetTexture(bookIcon)
    if button.CreateMaskTexture and face.AddMaskTexture then
        local mask = button:CreateMaskTexture(nil, "ARTWORK")
        mask:SetTexture("Interface\\CharacterFrame\\TempPortraitAlphaMask", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
        mask:SetAllPoints(face)
        face:AddMaskTexture(mask)
    end
    local ring = button:CreateTexture(nil, "OVERLAY")
    ring:SetSize(44, 44)
    ring:SetPoint("TOPLEFT")
    ring:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")
    button:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
    button:RegisterForDrag("LeftButton")
    button:SetScript("OnMouseDown", function(self) self.dragged = false end)
    button:SetScript("OnDragStart", function(self)
        self.dragged = true
        self:SetScript("OnUpdate", followCursor)
    end)
    button:SetScript("OnDragStop", function(self)
        self:SetScript("OnUpdate", nil)
        followCursor()
    end)
    button:SetScript("OnClick", function(self) if not self.dragged then togglePanel() end end)
    addTooltip(button, strings.launcher .. "\n" .. strings.moveLauncher)
end

local frame = CreateFrame("Frame")
frame:RegisterEvent("PLAYER_LOGIN")
frame:RegisterEvent("PLAYER_LOGOUT")
frame:SetScript("OnEvent", function(_, event)
    if event == "PLAYER_LOGOUT" then
        if player then remember(player.requested); player:Stop() end
        return
    end
    WoWBookHistory = WoWBookHistory or {}
    WOWBookSettings = WOWBookSettings or {}
    options = WOWBookSettings
    options.hiddenDemos = options.hiddenDemos or {}
    if C_AddOns.GetAddOnInfo("WOWBook_Library") then C_AddOns.LoadAddOn("WOWBook_Library") end
    makePanel()
    makeLauncher()
    chooseInitial(options.autoplay == true)
    panel:SetShown(not WoWBookHidden)
    SLASH_WOWBOOK1 = "/wowbook"
    SlashCmdList.WOWBOOK = togglePanel
    local refresh = 0
    frame:SetScript("OnUpdate", function(_, elapsed)
        if player then player:Update(ns.IsSpeaking(options)) end
        if not panel:IsShown() then return end
        refresh = refresh + elapsed
        if refresh >= 0.1 then
            refresh = 0
            draw()
        end
    end)
end)
