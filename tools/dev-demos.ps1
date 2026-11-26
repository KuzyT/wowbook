$ErrorActionPreference = 'Stop'
$addon = Join-Path $PSScriptRoot '..\addon\WOWBook'
$stage = [System.IO.Path]::GetTempFileName()

Add-Type -AssemblyName System.Speech
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$stories = @(
    'Every night the lantern keeper climbed the hill and lit the last lamp. One evening she found a small envelope tucked beneath the glass. Inside was a photograph of a ship, and a note. I saw your light again last winter. I had meant to tell you, but I did not know your name. She kept the photograph on her desk.',
    'On the day the river came to town, Ada folded her map and put it in her coat. It showed streets, bridges, and places to buy fresh bread. It did not show the stream now running through the bakery. She borrowed a pencil and drew the new river in blue. By supper, a neighbour had added three places to cross.'
)
try {
    for ($i = 0; $i -lt $stories.Count; $i++) {
        $id = ($i + 1).ToString('D32')
        $audio = Join-Path $addon "Demos\$id\Audio"
        New-Item -Path $audio -ItemType Directory -Force | Out-Null
        $speaker.SetOutputToWaveFile($stage)
        $speaker.Speak($stories[$i])
        $speaker.SetOutputToNull()
        for ($part = 0; $part -lt 6; $part++) {
            $target = Join-Path $audio ($part.ToString('D6') + '.ogg')
            ffmpeg -y -nostdin -hide_banner -loglevel error -i $stage -af apad -ss ($part * 5) -t 5 -ac 1 -ar 24000 -c:a libvorbis -q:a 4 $target
            if ($LASTEXITCODE) { throw "Could not encode demo fragment $part" }
        }
    }
} finally {
    $speaker.Dispose()
    Remove-Item -LiteralPath $stage -Force
}
