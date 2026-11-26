local _, ns = ...
local panel, title, cover, positionText, bar, toggle, stop, player, book
local options, draw
local white = "Interface\\Buttons\\WHITE8X8"
local icons = "Interface\\AddOns\\WOWBook\\Icons\\"

local function label(seconds)
    seconds = math.floor(seconds)
    return ("%d:%02d:%02d"):format(math.floor(seconds / 3600), math.floor(seconds / 60) % 60, seconds % 60)
end

local function remember(resume)
    if player then
        WoWBookHistory[book.id] = {position = player:Position(), resume = resume}
    end
end

local function selectBook(nextBook, canResume)
    if book == nextBook then return end
    if player then
        remember(false)
        player:Stop()
    end
    book, player = nextBook, nil
    options.selected = book and book.id
    if book then
        local initial, resume = ns.Bookmark(book)
        local function startFragment(index)
            local path = ("%s\\Audio\\%06d.ogg"):format(book.path, index - 1)
            local played, handle = PlaySoundFile(path, "Master")
            if played then return handle end
        end
        player = ns.NewPlayer(book.bounds, GetTime, startFragment, function(handle) StopSound(handle, 0) end, initial)
        player:Update(ns.IsSpeaking(options))
        if canResume and resume then player:Toggle() end
    end
    draw()
end

local function visible(entry)
    return not options.hiddenDemos[entry.id]
end

local function chooseInitial(canResume)
    local first
    for _, entry in ipairs(ns.books) do
        if visible(entry) then
            first = first or entry
            if entry.id == options.selected then first = entry; break end
        end
    end
    selectBook(first, canResume)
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

local function iconButton(name, description, action)
    local button = CreateFrame("Button", nil, panel)
    button:SetSize(25, 25)
    button:SetNormalTexture(icons .. name)
    button:SetHighlightTexture(white, "ADD")
    button:GetHighlightTexture():SetAlpha(0.13)
    addTooltip(button, description)
    button:SetScript("OnClick", action)
    return button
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
    panel:SetSize(336, 121)
    panel:SetPoint("TOPRIGHT", Minimap or UIParent, Minimap and "BOTTOMRIGHT" or "TOPRIGHT", -4, -25)
    panel:SetBackdrop({bgFile = white, edgeFile = white, edgeSize = 1})
    panel:SetBackdropColor(0.05, 0.07, 0.09, 0.97)
    panel:SetBackdropBorderColor(0.35, 0.40, 0.44, 1)
    panel:SetFrameStrata("DIALOG")
    panel:SetMovable(true)
    panel:SetClampedToScreen(true)
    panel:EnableMouse(true)
    panel:RegisterForDrag("LeftButton")
    panel:SetScript("OnDragStart", panel.StartMoving)
    panel:SetScript("OnDragStop", panel.StopMovingOrSizing)

    cover = panel:CreateTexture(nil, "ARTWORK")
    cover:SetSize(84, 84)
    cover:SetPoint("LEFT", 12, 0)
    title = CreateFrame("Button", nil, panel, "UIPanelButtonTemplate")
    title:SetPoint("TOPRIGHT", -67, -11)
    title:SetHeight(24)
    title:SetScript("OnClick", function(self)
        MenuUtil.CreateContextMenu(self, function(_, menu)
            menu:CreateTitle("WOWBook")
            for _, entry in ipairs(ns.books) do
                if visible(entry) then
                    menu:CreateRadio(entry.title:gsub("|", "||"), function() return entry == book end,
                        function() selectBook(entry, false) end)
                end
            end
        end)
    end)
    addTooltip(title, "Choose an audiobook")

    local close = iconButton("close", "Hide WOWBook", togglePanel)
    close:SetPoint("TOPRIGHT", -6, -10)
    local settings = iconButton("settings", "Player settings", function(self)
        MenuUtil.CreateContextMenu(self, function(_, menu)
            menu:CreateTitle("WOWBook")
            menu:CreateCheckbox("Compact player", function() return options.compact end,
                function() options.compact = not options.compact; draw() end)
            if CatQuestCore then
                menu:CreateCheckbox("Pause for CatQuest", function() return options.catquest ~= false end,
                    function() options.catquest = options.catquest == false end)
            end
            if C_TalkingHead then
                menu:CreateCheckbox("Pause for Talking Head dialogue", function() return options.talkingHead ~= false end,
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
        end)
    end)
    settings:SetPoint("RIGHT", close, "LEFT", -4, 0)

    positionText = panel:CreateFontString(nil, "ARTWORK", "GameFontHighlightSmall")
    positionText:SetPoint("TOPLEFT", title, "BOTTOMLEFT", 2, -8)
    bar = CreateFrame("StatusBar", nil, panel)
    bar:SetPoint("TOPLEFT", title, "BOTTOMLEFT", 0, -29)
    bar:SetPoint("RIGHT", panel, "RIGHT", -15, 0)
    bar:SetHeight(7)
    bar:SetStatusBarTexture(white)
    bar:SetStatusBarColor(0.76, 0.64, 0.43)
    local background = bar:CreateTexture(nil, "BACKGROUND")
    background:SetAllPoints()
    background:SetColorTexture(0.19, 0.22, 0.25)
    bar:EnableMouse(true)
    bar:SetScript("OnMouseUp", playerAction(function()
        local mouse = GetCursorPosition() / bar:GetEffectiveScale()
        local fraction = math.max(0, math.min(1, (mouse - bar:GetLeft()) / bar:GetWidth()))
        player:Seek(fraction * book.bounds[#book.bounds])
    end))

    local back = iconButton("back", "Back 15 seconds", playerAction(function() player:Seek(player:Position() - 15) end))
    back:SetPoint("TOPLEFT", bar, "BOTTOMLEFT", 0, -7)
    toggle = iconButton("play", function() return player and player.requested and "Pause" or "Play" end,
        playerAction(function() player:Toggle() end))
    toggle:SetPoint("LEFT", back, "RIGHT", 8, 0)
    stop = iconButton("stop", "Stop and keep your place", playerAction(function()
        player.requested = false
        player:Stop()
        remember(false)
    end))
    stop:SetPoint("LEFT", toggle, "RIGHT", 8, 0)
    local forward = iconButton("forward", "Forward 15 seconds",
        playerAction(function() player:Seek(player:Position() + 15) end))
    forward:SetPoint("LEFT", stop, "RIGHT", 8, 0)
end

draw = function()
    local showCover = book and book.cover and not options.compact
    cover:SetShown(not not showCover)
    if showCover then cover:SetTexture(book.path .. "\\cover") end
    title:SetPoint("TOPLEFT", showCover and 107 or 12, -11)
    title:SetText(book and book.title:gsub("|", "||") or "No books")
    title:SetEnabled(book ~= nil)
    local duration = book and book.bounds[#book.bounds] or 0
    local position = player and player:Position() or 0
    local status = player and (player.failed and " · Audio unavailable"
        or (player.requested and not player:IsPlaying() and " · Waiting for dialogue")) or ""
    if type(status) ~= "string" then status = "" end
    positionText:SetText(label(position) .. " / " .. label(duration) .. status)
    bar:SetMinMaxValues(0, math.max(1, duration))
    bar:SetValue(position)
    toggle:SetNormalTexture(icons .. (player and player.requested and "pause" or "play"))
end

local function makeLauncher()
    if not Minimap then return end
    local button = CreateFrame("Button", "WOWBookMinimapButton", Minimap)
    button:SetSize(27, 27)
    button:SetPoint("BOTTOMLEFT", 3, 7)
    button:SetFrameLevel(Minimap:GetFrameLevel() + 8)
    button:SetNormalTexture("Interface\\Icons\\INV_Misc_Book_11")
    button:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
    button:SetScript("OnClick", togglePanel)
    addTooltip(button, "Show or hide WOWBook")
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
    chooseInitial(true)
    panel:SetShown(not WoWBookHidden)
    SLASH_WOWBOOK1 = "/wowbook"
    SlashCmdList.WOWBOOK = togglePanel
    C_Timer.NewTicker(0.1, function()
        if player then player:Update(ns.IsSpeaking(options)) end
        if panel:IsShown() then draw() end
    end)
end)
